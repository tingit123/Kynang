"""Canonical-only cache keyed by live catalog contents. Never stores CVs or answers."""
import threading,time
from sqlalchemy import text
from src.services.live_chatbot import source
from src.services.live_cv_matching import catalog
_lock=threading.RLock();_revision=None;_cached=None

def load_catalog():
    global _revision,_cached
    start=time.perf_counter()
    with source().connection() as conn:
        skills=conn.execute(text("SELECT COUNT(*) n,COALESCE(SUM(CRC32(CONCAT_WS('|',s.skill_id,s.skill_name,s.skill_type_id,t.type_code))),0) h FROM skills s JOIN skill_types t USING(skill_type_id)")).one()
        aliases=conn.execute(text("SELECT COUNT(*) n,COALESCE(SUM(CRC32(CONCAT_WS('|',skill_id,alias_text))),0) h FROM skill_aliases")).one()
    revision=(tuple(skills),tuple(aliases))
    with _lock:
        hit=revision==_revision and _cached is not None
        if not hit:_cached=catalog();_revision=revision
        return _cached,{'catalog_query_ms':round((time.perf_counter()-start)*1000,2),'catalog_cache_hit':hit}
