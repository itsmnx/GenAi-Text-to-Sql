# utils/db_schema.py
"""Real schema of the database users query (database/company.db).

The old code took its "schema" from the CSV *training datasets* (train.csv,
test.csv ... with columns context/question/answer), so the LLM never knew that
tables like Employee exist and had to guess -> hallucinated SQL.
This module reads the actual SQLite database instead, and can also verify and
run a query against it read-only.
"""
import os
import sqlite3
import time

# App-internal tables the chatbot must never expose or query
INTERNAL_TABLES = {'users', 'sessions', 'query_history', 'queryhistory', 'sqlite_sequence'}

_cache = {'mtime': None, 'schema': None}


def db_path():
    return os.path.abspath(os.getenv('QUERY_DATABASE_PATH',
                                     os.getenv('DATABASE_PATH', 'database/company.db')))


def _is_internal(table):
    t = (table or '').lower()
    return t in INTERNAL_TABLES or t.startswith('sqlite_')


def _connect_ro():
    conn = sqlite3.connect(f'file:{db_path()}?mode=ro', uri=True, timeout=5)
    conn.row_factory = sqlite3.Row
    return conn


def get_schema():
    """{table: {'columns': [{'name','type','pk'}], 'fks': [...], 'rows': n}} - cached until the DB file changes."""
    path = db_path()
    mtime = os.path.getmtime(path) if os.path.exists(path) else None
    if _cache['schema'] is not None and _cache['mtime'] == mtime:
        return _cache['schema']
    schema = {}
    if mtime is None:
        _cache.update(mtime=None, schema=schema)
        return schema
    with _connect_ro() as conn:
        tables = [r[0] for r in conn.execute(
            "SELECT name FROM sqlite_master WHERE type IN ('table','view') ORDER BY name")]
        for t in tables:
            if _is_internal(t):
                continue
            cols = [{'name': r['name'], 'type': r['type'] or 'TEXT', 'pk': bool(r['pk'])}
                    for r in conn.execute(f'PRAGMA table_info("{t}")')]
            fks = [{'column': r['from'], 'ref_table': r['table'], 'ref_column': r['to']}
                   for r in conn.execute(f'PRAGMA foreign_key_list("{t}")')]
            rows = conn.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
            schema[t] = {'columns': cols, 'fks': fks, 'rows': rows}
    _cache.update(mtime=mtime, schema=schema)
    return schema


def table_names():
    return list(get_schema().keys())


def schema_summary():
    """Short human-readable list, e.g. 'Employee(id, name, salary, department)'."""
    return '; '.join(f"{t}({', '.join(c['name'] for c in info['columns'])})"
                     for t, info in get_schema().items())


def schema_prompt(sample_rows=3):
    """CREATE TABLE statements + a few sample rows, the format LLMs follow best."""
    parts = []
    schema = get_schema()
    with _connect_ro() as conn:
        for t, info in schema.items():
            cols = []
            for c in info['columns']:
                cols.append(f"  {c['name']} {c['type']}{' PRIMARY KEY' if c['pk'] else ''}")
            for fk in info['fks']:
                cols.append(f"  FOREIGN KEY ({fk['column']}) REFERENCES {fk['ref_table']}({fk['ref_column']})")
            parts.append(f'CREATE TABLE {t} (\n' + ',\n'.join(cols) + '\n);')
            if sample_rows:
                rows = conn.execute(f'SELECT * FROM "{t}" LIMIT {int(sample_rows)}').fetchall()
                if rows:
                    sample = '\n'.join('--   ' + ' | '.join(str(v) for v in tuple(r)) for r in rows)
                    parts.append(f'-- {info["rows"]} rows. Sample rows of {t}:\n{sample}')
    return '\n\n'.join(parts) if parts else '-- (database has no user tables)'


# ---------------------------------------------------------------- read-only guard
_ALLOWED_ACTIONS = {
    sqlite3.SQLITE_SELECT,
    sqlite3.SQLITE_READ,
    sqlite3.SQLITE_FUNCTION,
    getattr(sqlite3, 'SQLITE_RECURSIVE', 33),   # WITH RECURSIVE
}


def _authorizer(action, arg1, arg2, dbname, source):
    if action not in _ALLOWED_ACTIONS:
        return sqlite3.SQLITE_DENY
    if action == sqlite3.SQLITE_READ and _is_internal(arg1):
        return sqlite3.SQLITE_DENY
    return sqlite3.SQLITE_OK


def verify_sql(sql):
    """Compile the query against the real DB without running it.
    Returns (ok, error). Catches 'no such table', 'no such column', syntax errors,
    and anything that is not a pure read of user tables."""
    if not sql or not sql.strip():
        return False, 'empty SQL'
    try:
        with _connect_ro() as conn:
            conn.set_authorizer(_authorizer)
            conn.execute('EXPLAIN ' + sql).fetchall()
        return True, None
    except (sqlite3.Error, sqlite3.Warning) as e:
        msg = str(e)
        if 'one statement at a time' in msg:
            msg = 'only a single SQL statement is allowed'
        elif 'not authorized' in msg or 'prohibited' in msg:
            msg = 'query must only read the data tables (no writes, no internal tables)'
        return False, msg


def execute_readonly(sql, max_rows=200, timeout_s=5):
    """Run a verified SELECT read-only. Returns dict(columns, rows, row_count, truncated, ms)."""
    start = time.time()
    with _connect_ro() as conn:
        conn.set_authorizer(_authorizer)
        deadline = start + timeout_s
        conn.set_progress_handler(lambda: 1 if time.time() > deadline else 0, 10000)
        cur = conn.execute(sql)
        columns = [d[0] for d in (cur.description or [])]
        rows = cur.fetchmany(max_rows + 1)
    truncated = len(rows) > max_rows
    rows = [list(r) for r in rows[:max_rows]]
    return {'columns': columns, 'rows': rows, 'row_count': len(rows),
            'truncated': truncated, 'ms': round((time.time() - start) * 1000, 1)}


# ---------------------------------------------------------------- UI helpers
_NUM_TYPES = ('INT', 'REAL', 'NUM', 'DEC', 'FLOA', 'DOUB')


def preview(max_rows=20):
    """Tables with their columns and first rows, for the 'Your database' view."""
    out = []
    schema = get_schema()
    with _connect_ro() as conn:
        for t, info in schema.items():
            cur = conn.execute(f'SELECT * FROM "{t}" LIMIT {int(max_rows)}')
            out.append({
                'table': t,
                'row_count': info['rows'],
                'columns': info['columns'],
                'rows': [list(r) for r in cur.fetchall()],
            })
    return out


def example_questions(per_table=7):
    """Plain-English example questions built from the real columns of each table."""
    examples = {}
    schema = get_schema()
    with _connect_ro() as conn:
        for t, info in schema.items():
            cols = [c for c in info['columns'] if not c['pk'] and c['name'].lower() != 'id']
            nums = [c['name'] for c in cols if any(k in (c['type'] or '').upper() for k in _NUM_TYPES)]
            texts = [c['name'] for c in cols if c['name'] not in nums]
            name_col = next((c for c in texts if 'name' in c.lower()), None)

            group_col, group_val = None, None
            for c in texts:
                if c == name_col:
                    continue
                row = conn.execute(
                    f'SELECT "{c}", COUNT(*) n, (SELECT COUNT(DISTINCT "{c}") FROM "{t}") d '
                    f'FROM "{t}" WHERE "{c}" IS NOT NULL GROUP BY "{c}" ORDER BY n DESC LIMIT 1').fetchone()
                if row and 1 < row['d'] < info['rows']:
                    group_col, group_val = c, row[0]
                    break

            q = [f'Show all records from the {t} table']
            if nums:
                n = nums[0]
                q.append(f'Find the second highest {n} in {t}')
                if name_col:
                    q.append(f'Who has the highest {n} in {t}?')
                q.append(f'Show {t} records where {n} is above the average {n}')
                if group_col:
                    q.append(f'Average {n} for each {group_col} in {t}')
                    q.append(f'Rank {t} by {n} within each {group_col}')
            if group_col:
                q.append(f"Show {t} records where {group_col} is '{group_val}'")
            elif name_col:
                first = conn.execute(f'SELECT "{name_col}" FROM "{t}" WHERE "{name_col}" <> \'\' LIMIT 1').fetchone()
                if first and first[0]:
                    q.append(f"Show {t} records whose {name_col} starts with '{str(first[0])[0]}'")
            examples[t] = q[:per_table]
    return examples
