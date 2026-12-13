# agents/groq_agent.py
"""Schema-grounded NL -> SQL with Groq.

Why the old version hallucinated:
  * its "schema" came from the CSV training datasets (train/test/... with
    columns context/question/answer), not from the real database, so the model
    had never heard of tables like Employee;
  * nothing checked the generated SQL against the database, so made-up tables
    and columns went straight to the user.

Now:
  1. the prompt contains the real CREATE TABLE statements + sample rows
     from database/company.db (utils/db_schema.py);
  2. every generated query is compiled against that database (read-only);
  3. if SQLite reports an error (no such column, syntax...), the error is sent
     back to the model to repair, up to MAX_ATTEMPTS times;
  4. if the request cannot be answered from the schema, we say so honestly
     instead of returning an unrelated query.
"""
import json
import os
import re
from typing import Dict, Optional

from utils import db_schema

try:
    import groq as _groq_module          # noqa: F401
    HAS_GROQ = bool(os.getenv('GROQ_API_KEY'))
except ImportError:
    _groq_module = None
    HAS_GROQ = False

MAX_ATTEMPTS = 3

# llama-3.3-70b-versatile was shut down by Groq on 16 Aug 2026 (free/dev tiers).
# Groq's recommended replacements; the next one is tried if a model is retired.
DEFAULT_MODEL = 'openai/gpt-oss-120b'
FALLBACK_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.6-27b', 'openai/gpt-oss-20b']

SYSTEM_PROMPT = """You are a careful SQLite expert and SQL teacher inside a text-to-SQL application.
You receive the REAL database schema (with sample rows) and a user's message.

Reply with ONLY a JSON object (no markdown fences, no extra text), in exactly one of these forms:

1) The user wants data from the database (most messages):
{"type": "query", "sql": "<one SQLite SELECT query>", "explanation": "<1-3 plain-English sentences saying what the query does and how>"}

2) The user asks about a SQL concept, keyword or technique (e.g. "explain CTE", "what is a JOIN",
   "difference between WHERE and HAVING", "how does GROUP BY work"):
{"type": "concept", "answer": "<clear teaching explanation, 4-10 sentences, plain text; use `backticks` for SQL keywords; use \\n for new paragraphs>",
 "sql": "<a short SELECT on THESE tables that demonstrates the concept, or null if impossible>",
 "explanation": "<1-2 sentences on what the example query shows>"}

3) The request needs data that is not in the schema, or is unrelated to SQL/databases:
{"type": "mismatch", "sql": null, "error": "SCHEMA_MISMATCH", "explanation": "<what is missing or why it cannot be answered, and what IS available>"}

Rules:
- Use ONLY tables and columns that appear in the schema, spelled exactly as in the schema.
  Map the user's words to them case-insensitively ("employee table" -> Employee, "employees" -> Employee).
- Never invent tables, columns, joins, filters or values the user did not ask for.
- Exactly one read-only SELECT statement (CTEs allowed). Never INSERT/UPDATE/DELETE/DDL/PRAGMA.
- SQLite dialect: LIMIT/OFFSET (no TOP), date('now','-30 day') (no DATE_SUB/NOW()), || for concatenation;
  window functions such as DENSE_RANK() are supported.
- "Nth highest/lowest X": rank DISTINCT values so ties are handled, e.g.
  SELECT DISTINCT X FROM T ORDER BY X DESC LIMIT 1 OFFSET N-1.
- Add LIMIT only when the user asks for a number of rows ("top 5", "first 10") or for an Nth value.
- Use LIKE '%term%' for partial text matches and = for exact values (match the casing seen in sample rows).
- Users make typos ("hishest", "form employee") - infer the intent.
- If a data request is answerable only partly or not at all from this schema, use form 3.
- Example queries in form 2 must also follow every rule above (real tables/columns only, read-only)."""


class GroqAgent:
    """Schema-aware Groq agent for SQL generation."""

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv('GROQ_API_KEY')
        self.model = os.getenv('GROQ_MODEL', DEFAULT_MODEL)
        self._client = None
        self.custom_schema = None          # set via set_schema() (used by tests)

    # ------------------------------------------------------------ schema
    def set_schema(self, schema: Dict):
        """Override the schema (dict table -> {'columns': [...]}). Disables DB verification."""
        self.custom_schema = schema

    @property
    def schema(self):
        if self.custom_schema is not None:
            return self.custom_schema
        return {t: {'columns': [c['name'] for c in info['columns']]}
                for t, info in db_schema.get_schema().items()}

    def get_schema_context(self) -> str:
        if self.custom_schema is not None:
            return '\n'.join(f"CREATE TABLE {t} ({', '.join(i.get('columns', []))});"
                             for t, i in self.custom_schema.items())
        return db_schema.schema_prompt(sample_rows=3)

    def build_schema_prompt(self, user_query: str) -> str:
        return (f"Database Schema:\n{self.get_schema_context()}\n\n"
                f"User Query: \"{user_query}\"\n\n"
                "Return the JSON object now (use SCHEMA_MISMATCH if the schema cannot answer it).")

    # ------------------------------------------------------------ LLM
    def _get_client(self):
        if self._client is None:
            if _groq_module is None:
                raise RuntimeError("The 'groq' package is not installed (pip install groq)")
            key = self.api_key or os.getenv('GROQ_API_KEY')
            if not key:
                raise RuntimeError('GROQ_API_KEY is not set in .env')
            self._client = _groq_module.Groq(api_key=key)
        return self._client

    def _chat(self, messages):
        """Call Groq; if the configured model is retired/unavailable, try the fallbacks."""
        client = self._get_client()
        candidates = [self.model] + [m for m in FALLBACK_MODELS if m != self.model]
        last_exc = None
        for model in candidates:
            kwargs = dict(model=model, messages=messages, temperature=0,
                          max_tokens=4000)          # reasoning models spend tokens thinking first
            if 'gpt-oss' in model:
                kwargs['reasoning_effort'] = 'low'
            try:
                try:
                    resp = client.chat.completions.create(**kwargs)
                except Exception as e:           # older SDK / model without reasoning_effort
                    if 'reasoning_effort' in kwargs and 'reasoning' in str(e).lower():
                        kwargs.pop('reasoning_effort')
                        resp = client.chat.completions.create(**kwargs)
                    else:
                        raise
            except Exception as e:
                msg = str(e).lower()
                if 'model_not_found' in msg or 'decommissioned' in msg or 'does not exist' in msg:
                    print(f"⚠️ Groq model '{model}' unavailable, trying next...")
                    last_exc = e
                    continue
                raise
            if model != self.model:
                print(f"ℹ️ Using Groq model '{model}' (set GROQ_MODEL={model} in .env)")
                self.model = model
            content = resp.choices[0].message.content or ''
            return re.sub(r'<think>.*?</think>', '', content, flags=re.S | re.I).strip()
        raise last_exc

    @staticmethod
    def _parse(raw: str) -> Dict:
        """Parse the model's JSON; fall back to pulling SQL out of free text."""
        text = re.sub(r'^```(?:json|sql)?\s*|\s*```$', '', raw.strip(), flags=re.I)
        start, end = text.find('{'), text.rfind('}')
        if start != -1 and end > start:
            try:
                data = json.loads(text[start:end + 1])
                if isinstance(data, dict):
                    return data
            except json.JSONDecodeError:
                pass
        if 'SCHEMA_MISMATCH' in raw.upper():
            return {'sql': None, 'error': 'SCHEMA_MISMATCH', 'explanation': ''}
        m = re.search(r'```(?:sql)?\s*(.*?)```', raw, re.S | re.I)
        sql = m.group(1) if m else raw
        m = re.search(r'\b(WITH|SELECT)\b.*', sql, re.S | re.I)
        return {'sql': m.group(0).strip() if m else None, 'explanation': ''}

    # ------------------------------------------------------------ main API
    def generate_sql(self, user_query: str) -> Dict:
        base = {'success': False, 'sql': None, 'explanation': '', 'error': None,
                'method': 'groq', 'schema_mismatch': False, 'attempts': 0,
                'kind': 'query', 'answer': None}
        messages = [{'role': 'system', 'content': SYSTEM_PROMPT},
                    {'role': 'user', 'content': self.build_schema_prompt(user_query)}]
        verify = self.custom_schema is None
        last_error = None

        for attempt in range(1, MAX_ATTEMPTS + 1):
            base['attempts'] = attempt
            try:
                raw = self._chat(messages)
            except RuntimeError as e:
                return {**base, 'error': str(e), 'method': 'groq_unavailable'}
            except Exception as e:
                return {**base, 'error': f'Groq API error: {type(e).__name__}: {e}',
                        'method': 'groq_error'}

            data = self._parse(raw)
            is_concept = str(data.get('type', '')).lower() == 'concept' and data.get('answer')
            if is_concept:
                base['answer'] = str(data['answer']).replace('\\n', '\n').strip()
                base['kind'] = 'concept'
                if not data.get('sql'):                   # pure explanation, no example possible
                    return {**base, 'success': True, 'method': 'concept',
                            'explanation': data.get('explanation', '')}

            if not data.get('sql'):                       # model said SCHEMA_MISMATCH (or gave nothing)
                available = db_schema.schema_summary() if verify else ', '.join(self.schema)
                return {**base, 'schema_mismatch': True, 'method': 'groq_schema_mismatch',
                        'error': 'Schema mismatch: the requested data does not exist in the database. '
                                 f'Available tables: {available}',
                        'explanation': data.get('explanation', '')}

            sql = self._clean_sql(data['sql'])
            if not verify:
                return {**base, 'success': True, 'sql': sql,
                        'explanation': data.get('explanation', '')}

            ok, err = db_schema.verify_sql(sql)
            if ok:
                method = 'groq' if attempt == 1 else 'groq_repaired'
                if base.get('kind') == 'concept':
                    method = 'concept' if attempt == 1 else 'concept_repaired'
                return {**base, 'success': True, 'sql': sql,
                        'explanation': data.get('explanation', ''), 'method': method}

            last_error = err
            print(f"🔁 Attempt {attempt}: SQL rejected by database ({err}) -> asking model to fix")
            messages += [
                {'role': 'assistant', 'content': raw},
                {'role': 'user', 'content':
                    f'Running that SQL on the real SQLite database failed with: "{err}". '
                    'Fix it using ONLY the tables/columns in the schema, or answer with the '
                    'SCHEMA_MISMATCH form if the request cannot be answered. Reply with the JSON object only.'},
            ]

        if base.get('kind') == 'concept':
            return {**base, 'success': True, 'sql': None, 'method': 'concept',
                    'explanation': ''}
        return {**base, 'method': 'groq_invalid',
                'error': f'Could not produce a query that works on this database (last error: {last_error}). '
                         f'Available tables: {db_schema.schema_summary()}'}

    def _clean_sql(self, sql: str) -> str:
        """Normalise whitespace/semicolons; never changes query logic."""
        if not sql:
            return sql
        sql = sql.strip()
        sql = re.sub(r';\s*(LIMIT\b)', r' \1', sql, flags=re.I)   # "...; LIMIT 100" -> "... LIMIT 100"
        sql = re.sub(r';+\s*$', '', sql)                            # trailing semicolons
        return sql.strip()


groq_agent = GroqAgent()
