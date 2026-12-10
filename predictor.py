from flask import Flask, request, jsonify
import os
app=Flask(__name__)
# Synthetic training examples; per-dish ordinary least squares.
BASE={"Dosa":6,"Sandwich":4,"Poha":3,"Thali":9,"Tea":2,"Idli":5}
def fit(rows):
    n=len(rows); x=sum(a for a,b in rows)/n; y=sum(b for a,b in rows)/n
    slope=sum((a-x)*(b-y) for a,b in rows)/sum((a-x)**2 for a,b in rows)
    return y-slope*x,slope
MODELS={d:fit([(q,b+q+(q%3-1)*0.3) for q in range(12)]) for d,b in BASE.items()}
def estimate(dish,queue):
    a,b=MODELS[dish]
    return max(1,round(a+b*queue))
@app.get("/health")
def health(): return jsonify(status="ok",version=os.getenv("APP_VERSION","v1"))
@app.post("/predict")
def predict():
    data=request.get_json(silent=True) or {}
    dish,q=data.get("dish"),data.get("queue")
    if dish not in BASE or type(q)!=int or not 0<=q<=10000:return jsonify(error="Invalid input"),400
    return jsonify(minutes=estimate(dish,q),version=os.getenv("APP_VERSION","v1"))
