#!/bin/bash

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🧪 API TEST SCRIPT"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Testing member invoices API..."
echo ""
echo "Step 1: Check if server is running"
curl -s http://localhost:3000/api/health | jq '.' 2>/dev/null || echo "Server not running or jq not installed"
echo ""
echo "Step 2: Check admin invoices endpoint (requires admin login)"
echo "Note: This will fail if not logged in - that's expected"
curl -s http://localhost:3000/api/invoices | head -c 200
echo ""
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "To test member invoices:"
echo "1. Login as member in browser"
echo "2. Open DevTools (F12) → Console"
echo "3. Run: fetch('/api/member/invoices').then(r=>r.json()).then(console.log)"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

