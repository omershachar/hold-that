#!/bin/bash
# start | stop | status | tail  — runs serve.mjs detached, pid in logs/server.pid, stdout in logs/server.out
cd "$(dirname "$0")"; mkdir -p logs; PID=logs/server.pid; PORT=${PORT:-8790}
case "${1:-status}" in
  start) if [ -f $PID ] && kill -0 "$(cat $PID)" 2>/dev/null; then echo "already running (pid $(cat $PID))"; exit 0; fi
         nohup node serve.mjs $PORT > logs/server.out 2>&1 & echo $! > $PID; sleep 0.5; echo "started pid $(cat $PID) on port $PORT"; tail -1 logs/server.out ;;
  stop)  [ -f $PID ] && kill "$(cat $PID)" 2>/dev/null && rm -f $PID && echo stopped || echo "not running" ;;
  status) if [ -f $PID ] && kill -0 "$(cat $PID)" 2>/dev/null; then echo "running pid $(cat $PID) on port $PORT"; else echo "not running"; fi ;;
  tail)  tail -f logs/game.log ;;
  docker) shift; case "${1:-up}" in
            up)   docker compose up -d --build && echo "game: http://$(hostname -f 2>/dev/null || hostname):${PORT}/  logs: docker compose logs -f" ;;
            down) docker compose down ;;
            logs) docker compose logs -f --no-log-prefix ;;
            *) echo "usage: serve.sh docker up|down|logs"; exit 1 ;;
          esac ;;
  *) echo "usage: serve.sh start|stop|status|tail | docker up|down|logs"; exit 1 ;;
esac
