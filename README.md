# From Code to Counter
Smart canteen academic demo based on the presentation. Student menu, queue-aware pickup estimate, kitchen staff authorization, order ownership, ready notification via browser polling, outage fallback and metrics. Model is per-dish linear regression trained on synthetic samples, not real historical orders. No real payments or institutional login. Render uses a single Docker service with in-process predictor and ephemeral SQLite; restart may erase orders. Local Docker and Kubernetes use separate predictor service and persistent storage. Ready notification is in-app polling, not a deployed serverless function.

## Run locally
```sh
docker compose up -d --build
```
Open http://localhost:8000. Kitchen key: local-demo. Place an order, switch to kitchen, mark ready, return to student view. Test outage checkbox or stop predictor with docker compose stop predictor.

## Kubernetes (Docker Desktop kubeadm)
```sh
docker compose down
kubectl config use-context docker-desktop
docker build -t canteen:v1 .
docker build --build-arg APP_VERSION=v2 -t canteen:v2 .
kubectl apply -f k8s/all.yaml
kubectl rollout status deployment/canteen-order
kubectl rollout status deployment/canteen-predictor
kubectl port-forward svc/canteen-order 8000:8000
```
In another terminal:
```sh
kubectl scale deployment/canteen-predictor --replicas=4
kubectl get pods
kubectl set image deployment/canteen-predictor predictor=canteen:v2
kubectl rollout status deployment/canteen-predictor
kubectl rollout undo deployment/canteen-predictor
kubectl scale deployment/canteen-predictor --replicas=0
```
Place an order with predictor stopped; it is still confirmed. Restore with replicas=2. Scale predictor only; SQLite order service has one replica. OpenShift and serverless notifications are proposed extensions, not deployed.
