#!/bin/sh
set -eu
umask 077
while :; do
  code=0
  node watch.cjs || code=$?
  if [ "$code" != 42 ]; then
    echo "Browser stopped unexpectedly ($code). Retrying in 5s." >&2
    sleep 5
  fi
done
