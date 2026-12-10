import os,tempfile,unittest
from unittest.mock import patch
from predictor import estimate, BASE
import app
class Tests(unittest.TestCase):
    def test_flow(self):
        with tempfile.TemporaryDirectory() as d,patch.object(app,"DB",d+"/orders.db"),patch.object(app,"STAFF","test-key"):
            c=app.app.test_client(); a={"X-Student-Token":"a"*64}; b={"X-Student-Token":"b"*64}
            r=c.post("/api/orders",json={"dish":"Dosa","simulate_failure":True},headers=a)
            self.assertEqual(r.status_code,201); o=r.get_json(); self.assertIsNone(o["estimate"])
            path="/api/orders/"+str(o["id"])
            self.assertEqual(c.get(path,headers=b).status_code,404)
            self.assertEqual(c.post(path+"/ready",headers=a).status_code,403)
            self.assertEqual(c.post(path+"/ready",headers={"X-Staff-Key":"test-key"}).get_json()["status"],"Ready")
            self.assertEqual(c.get(path,headers=a).get_json()["status"],"Ready")
            self.assertEqual(c.post("/api/orders",json={"dish":"Dosa"},headers=a).status_code,201)
    def test_model(self):
        self.assertEqual(estimate("Dosa",6),12)
        # Held-out synthetic rows only; not real model performance.
        rows=[(d,q,b+q) for d,b in BASE.items() for q in [12,13,14]]
        self.assertLessEqual(sum(abs(estimate(d,q)-y) for d,q,y in rows)/len(rows),sum(abs(BASE[d]-y) for d,q,y in rows)/len(rows))
if __name__=="__main__":unittest.main()
