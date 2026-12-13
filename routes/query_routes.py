# routes/query_routes.py
"""NL -> SQL endpoint.

Old flow (removed) and why it gave wrong answers:
  1. ML classifier first - it only predicts one of 8 *query shapes* and fills a
     template with hard-coded tables (train / customers / orders);
  2. Groq with a schema built from the CSV training datasets, not the real DB;
  3. "direct Groq" with a hand-written fake schema (department, head, country);
  4. rule-based fallback that always returns customers/orders SQL
     (that is where "SUM(o.total_amount) AS total_spent" came from).
  Then the optimizer rewrote the result (e.g. replaced every '*', even COUNT(*)).

New flow: input check -> Groq grounded on the real database schema ->
compile-check on the real DB with automatic repair -> security check -> answer.
If no correct query is possible we say so instead of inventing one.
"""
from datetime import datetime
import os

import sqlparse
from flask import Blueprint, request, jsonify

from auth.auth import optional_auth, get_current_user_identity
from agents.explanation_agent import explanation_agent
from agents.optimizer_agent import optimizer_agent
from agents.security_agent import security_agent
from agents.impact_agent import impact_agent
from agents.groq_agent import groq_agent, HAS_GROQ
from database.db_utils import get_db
from database.models import DatabaseModels
from utils import db_schema

query_bp = Blueprint('query', __name__, url_prefix='/api')


def pretty_sql(sql):
    return sqlparse.format(sql, reindent=True, keyword_case='upper').strip()


def save_query_history(username, natural_query, generated_sql):
    if not username or username == 'guest':
        return None
    try:
        with get_db() as conn:
            return DatabaseModels.save_query_history(conn, username, natural_query, generated_sql)
    except Exception as e:
        print(f"⚠️ Failed to save query history: {e}")
        return None


def _current_user():
    try:
        if getattr(request, 'user', None):
            return get_current_user_identity() or 'guest'
    except Exception:
        pass
    return 'guest'


@query_bp.route('/query', methods=['POST'])
@optional_auth
def process_query():
    """Natural language -> SQL for the real database."""
    try:
        data = request.get_json(silent=True) or {}
        user_query = (data.get('query') or '').strip()
        current_user = _current_user()

        if not user_query:
            return jsonify({'success': False, 'error': 'No query provided',
                            'message': 'Please type what you want to query.'}), 400

        # 1. Input validation (XSS / injection attempts)
        input_result = security_agent.validate_input(user_query)
        if not input_result['valid']:
            return jsonify({'success': False, 'error': 'Invalid query',
                            'message': input_result['message']}), 400

        print(f"\n{'=' * 60}\n📝 Query: {user_query}\n👤 User: {current_user}\n"
              f"📊 Tables: {db_schema.table_names()}\n{'=' * 60}")

        # 2. Generate with Groq, grounded on + verified against the real DB
        result = groq_agent.generate_sql(user_query)

        if not result['success']:
            if result.get('schema_mismatch'):
                status, err = 422, 'Schema mismatch'
            elif result.get('method') in ('groq_unavailable', 'groq_error'):
                status, err = 503, 'SQL generator unavailable'
            else:
                status, err = 422, 'Could not generate a valid query'
            print(f"⚠️ {err}: {result.get('error')}")
            return jsonify({'success': False, 'error': err,
                            'message': result.get('explanation') or result.get('error'),
                            'details': result.get('error'),
                            'available_tables': db_schema.schema_summary()}), status

        sql = result.get('sql')

        # Concept question answered without an example query
        if not sql:
            return jsonify({
                'success': True, 'kind': 'concept', 'query': user_query,
                'answer': result.get('answer'), 'sql': None, 'explanation': '',
                'method': result['method'], 'has_groq': HAS_GROQ, 'user': current_user,
                'timestamp': datetime.now().isoformat(),
            })

        # 3. Security layer (defence in depth; db_schema already enforces read-only)
        is_safe, sec_error, _ = security_agent.validate_and_block(sql)
        if not is_safe:
            return jsonify({'success': False, 'error': 'Security check failed',
                            'message': sec_error}), 400

        print(f"✅ SQL ({result['method']}, attempts={result.get('attempts')}): {sql}")

        # 4. History
        if current_user != 'guest':
            save_query_history(current_user, user_query, sql)

        # 5. Response - the SQL is returned exactly as verified (not rewritten)
        explanation = result.get('explanation') or explanation_agent.explain_query(sql)
        return jsonify({
            'success': True,
            'kind': result.get('kind', 'query'),
            'answer': result.get('answer'),
            'query': user_query,
            'sql': pretty_sql(sql),
            'explanation': explanation,
            'method': result['method'],
            'verified': True,
            'security_check': security_agent.check_security(sql),
            'impact': impact_agent.analyze_impact(sql),
            'optimization_tips': optimizer_agent.suggest_index(sql),
            'has_groq': HAS_GROQ,
            'user': current_user,
            'timestamp': datetime.now().isoformat(),
            'discovered_tables': db_schema.table_names(),
        })

    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({'success': False, 'error': 'Internal server error',
                        'message': f'Something went wrong: {type(e).__name__}'}), 500


@query_bp.route('/execute', methods=['POST'])
@optional_auth
def execute_query():
    """Run a SELECT read-only on the real database and return the rows."""
    data = request.get_json(silent=True) or {}
    sql = (data.get('sql') or '').strip().rstrip(';')
    if not sql:
        return jsonify({'success': False, 'error': 'No SQL provided'}), 400

    is_safe, sec_error, _ = security_agent.validate_and_block(sql)
    if not is_safe:
        return jsonify({'success': False, 'error': 'Security check failed', 'message': sec_error}), 400
    ok, err = db_schema.verify_sql(sql)
    if not ok:
        return jsonify({'success': False, 'error': 'Invalid SQL', 'message': err}), 400
    try:
        return jsonify({'success': True, **db_schema.execute_readonly(sql)})
    except Exception as e:
        return jsonify({'success': False, 'error': 'Execution failed', 'message': str(e)}), 400


@query_bp.route('/schema', methods=['GET'])
def get_schema():
    """Tables and columns the generator is allowed to use."""
    return jsonify({'success': True, 'tables': db_schema.get_schema(),
                    'summary': db_schema.schema_summary()})


@query_bp.route('/schema/preview', methods=['GET'])
def schema_preview():
    """Tables + sample rows + example questions, for the 'Your database' walkthrough."""
    try:
        return jsonify({'success': True,
                        'tables': db_schema.preview(max_rows=request.args.get('rows', 20, type=int)),
                        'examples': db_schema.example_questions()})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@query_bp.route('/groq/status', methods=['GET'])
def groq_status():
    has_key = bool(os.getenv('GROQ_API_KEY'))
    return jsonify({
        'available': HAS_GROQ and has_key,
        'api_key_set': has_key,
        'model': groq_agent.model,
        'schema_available': bool(db_schema.table_names()),
        'message': 'Groq is configured and ready' if has_key else 'GROQ_API_KEY not set',
        'has_groq': HAS_GROQ and has_key,
    })


@query_bp.route('/status', methods=['GET'])
def full_status():
    return jsonify({
        'groq': {'available': HAS_GROQ, 'api_key_set': bool(os.getenv('GROQ_API_KEY')),
                 'model': groq_agent.model},
        'database': {'path': db_schema.db_path(), 'tables': db_schema.table_names()},
        'timestamp': datetime.now().isoformat(),
    })


@query_bp.route('/explain', methods=['POST'])
def explain_query():
    data = request.get_json(silent=True) or {}
    sql = data.get('sql', '')
    if not sql:
        return jsonify({'error': 'No SQL provided'}), 400
    return jsonify({'sql': sql, 'explanation': explanation_agent.explain_query(sql),
                    'formatted_sql': pretty_sql(sql)})


@query_bp.route('/optimize', methods=['POST'])
def optimize_query():
    data = request.get_json(silent=True) or {}
    sql = data.get('sql', '')
    if not sql:
        return jsonify({'error': 'No SQL provided'}), 400
    optimized = optimizer_agent.optimize(sql)
    ok, err = db_schema.verify_sql(optimized)
    if not ok:                       # never hand back an "optimization" that breaks the query
        optimized = sql
    return jsonify({'original': sql, 'optimized': optimized,
                    'suggestions': optimizer_agent.suggest_index(sql),
                    'impact': impact_agent.analyze_impact(optimized)})


@query_bp.route('/security/check', methods=['POST'])
def check_security():
    data = request.get_json(silent=True) or {}
    sql = data.get('sql', '')
    if not sql:
        return jsonify({'error': 'No SQL provided'}), 400
    return jsonify(security_agent.check_security(sql))
