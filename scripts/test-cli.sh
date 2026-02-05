#!/bin/bash
# CLI Integration Test Script
# Tests the null0 CLI for basic functionality and resource usage

set -e

echo "===== null0 CLI Integration Tests ====="
echo ""

# Build first
echo "1. Building..."
npm run build > /dev/null 2>&1
echo "   ✓ Build successful"

# Test help command
echo ""
echo "2. Testing basic commands..."
if node dist/index.js --help > /dev/null 2>&1; then
  echo "   ✓ --help works"
else
  echo "   ✗ --help failed"
  exit 1
fi

# Test version
if node dist/index.js --version > /dev/null 2>&1; then
  echo "   ✓ --version works"
else
  echo "   ✗ --version failed"
  exit 1
fi

# Resource monitoring
echo ""
echo "3. Resource Usage Test..."

# Start the chat command in background and monitor resources
timeout 5 node dist/index.js chat 2>&1 &
PID=$!
sleep 2

if ps -p $PID > /dev/null 2>&1; then
  # Get memory usage
  MEM=$(ps -o rss= -p $PID 2>/dev/null | tr -d ' ')
  if [ -n "$MEM" ]; then
    MEM_MB=$((MEM / 1024))
    echo "   Memory usage: ${MEM_MB}MB"
    if [ $MEM_MB -gt 500 ]; then
      echo "   ⚠ Warning: High memory usage (>500MB)"
    else
      echo "   ✓ Memory usage acceptable"
    fi
  fi

  # Get CPU usage
  CPU=$(ps -o %cpu= -p $PID 2>/dev/null | tr -d ' ')
  if [ -n "$CPU" ]; then
    echo "   CPU usage: ${CPU}%"
  fi
fi

# Cleanup
kill $PID 2>/dev/null || true
wait $PID 2>/dev/null || true

echo ""
echo "4. Running unit tests..."
npm test 2>&1 | tail -20

echo ""
echo "===== Tests Complete ====="
