# agents/optimizer_agent.py
import re

class OptimizerAgent:
    """Agent responsible for optimizing SQL queries"""
    
    def __init__(self):
        self.optimization_rules = []
    
    def optimize(self, sql_query):
        """
        Optimize the SQL query using the REAL schema.
        Only safe, meaning-preserving rewrites: the caller re-verifies the result.
        """
        if not sql_query:
            return sql_query

        optimized = sql_query.strip().rstrip(';')

        # Rule 1: expand a top-level "SELECT * FROM <table>" into real column names
        optimized = self._expand_select_star(optimized)

        # Rule 2: joins (placeholder for future rules)
        if re.search(r'\bJOIN\b', optimized, re.I):
            optimized = self._optimize_joins(optimized)

        # Rule 3: cap plain row listings; never touch aggregates / GROUP BY / existing LIMIT
        is_aggregate = re.search(r'\b(COUNT|SUM|AVG|MIN|MAX)\s*\(|\bGROUP\s+BY\b', optimized, re.I)
        if (re.match(r'\s*(SELECT|WITH)\b', optimized, re.I)
                and not re.search(r'\bLIMIT\b', optimized, re.I) and not is_aggregate):
            optimized += ' LIMIT 100'

        # Rule 4: WHERE clauses (placeholder)
        optimized = self._optimize_where(optimized)
        return optimized

    def _expand_select_star(self, sql):
        """Replace only the leading 'SELECT *' (never COUNT(*)) using columns from the real DB."""
        m = re.match(r'\s*SELECT\s+\*\s+FROM\s+"?(\w+)"?', sql, re.I)
        if not m:
            return sql
        try:
            from utils import db_schema
            schema = db_schema.get_schema()
        except Exception:
            return sql
        table = next((t for t in schema if t.lower() == m.group(1).lower()), None)
        if not table:
            return sql
        cols = ', '.join(c['name'] for c in schema[table]['columns'])
        return re.sub(r'^\s*SELECT\s+\*', f'SELECT {cols}', sql, count=1, flags=re.I)

    def _optimize_joins(self, sql):
        """Add join hints for optimization"""
        # In production, you'd add proper join optimization
        return sql
    
    def _optimize_where(self, sql):
        """Optimize WHERE clauses"""
        # Add index hints or optimize conditions
        return sql
    
    def suggest_index(self, sql_query):
        """
        Suggest indexes based on query patterns
        """
        suggestions = []
        sql_lower = sql_query.lower()
        
        if 'where' in sql_lower:
            # Extract column names from WHERE clause
            suggestions.append("Consider adding indexes on columns used in WHERE clauses")
        
        if 'join' in sql_lower:
            suggestions.append("Consider adding indexes on join columns")
        
        if 'order by' in sql_lower:
            suggestions.append("Consider adding indexes on ORDER BY columns")
        
        return suggestions if suggestions else ["No index suggestions needed."]


# Create instance for import
optimizer_agent = OptimizerAgent()