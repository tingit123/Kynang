import prepare_source_verified_v3 as v
def main():
 v.a.verify_live()
 db=v.a.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   c.execute("SELECT TABLE_NAME,COLUMN_NAME,CONSTRAINT_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('job_skills','worker_skills')")
   v.write('foreign_keys.json',c.fetchall())
   c.execute('SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,ACTION_TIMING,EVENT_MANIPULATION,ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')
   v.write('triggers.json',c.fetchall())
   c.execute("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('job_skills','worker_skills')")
   v.write('storage_engines.json',c.fetchall())
 finally:db.rollback();db.close()
if __name__=='__main__':main()
