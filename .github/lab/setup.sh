# $1 = checkout to prepare: local mongo, env, installs, seed
set -euxo pipefail
docker run -d --name mongo -p 27017:27017 mongo:8 mongod --replSet rs0 --bind_ip_all
sleep 5
docker exec mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
sed "s#^MONGODB_CONN_STRING=.*#MONGODB_CONN_STRING='mongodb://127.0.0.1:27017/monstar?replicaSet=rs0'#" "$1/backend/.env.template" > "$1/backend/.env"
(cd "$1/backend" && npm ci --no-audit >/dev/null && npm run seed) &
(cd "$1/frontend" && npm ci --no-audit >/dev/null)
wait %1
