#!/bin/bash

# Test Withdrawal Script
# Tests the withdrawal API endpoint with proper logging

API_URL="http://localhost:3500/api/v1"
TOKEN="$1"  # Pass JWT token as first argument

if [ -z "$TOKEN" ]; then
  echo "❌ Error: Please provide a JWT token"
  echo "Usage: ./test-withdrawal.sh <your-jwt-token>"
  exit 1
fi

echo "🔍 Testing Withdrawal Flow..."
echo "================================"
echo ""

# Step 1: Get user balance
echo "📊 Step 1: Checking balance..."
BALANCE_RESPONSE=$(curl -s -X GET "$API_URL/users/me" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json")

echo "Balance Response:"
echo "$BALANCE_RESPONSE" | jq '.'
echo ""

# Step 2: Get banks list
echo "🏦 Step 2: Fetching banks list..."
BANKS_RESPONSE=$(curl -s -X GET "$API_URL/payments/banks" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json")

echo "First 3 banks:"
echo "$BANKS_RESPONSE" | jq '.data[:3]'
echo ""

# Step 3: Resolve account
echo "✅ Step 3: Resolving account..."
RESOLVE_RESPONSE=$(curl -s -X POST "$API_URL/payments/resolve-account" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "accountNumber": "0123456789",
    "bankCode": "058"
  }')

echo "Resolve Response:"
echo "$RESOLVE_RESPONSE" | jq '.'
echo ""

# Step 4: Initiate withdrawal
echo "💸 Step 4: Initiating withdrawal..."
WITHDRAWAL_RESPONSE=$(curl -s -X POST "$API_URL/payments/withdraw" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 1000,
    "bankCode": "058",
    "accountNumber": "0123456789",
    "accountName": "Test Account",
    "bankName": "GTBank",
    "saveAccount": false,
    "reason": "Test withdrawal"
  }')

echo "Withdrawal Response:"
echo "$WITHDRAWAL_RESPONSE" | jq '.'
echo ""

# Check if successful
if echo "$WITHDRAWAL_RESPONSE" | jq -e '.success == true' > /dev/null; then
  echo "✅ Withdrawal successful!"
  echo "Transaction ID: $(echo $WITHDRAWAL_RESPONSE | jq -r '.data.transactionId')"
  echo "Amount: $(echo $WITHDRAWAL_RESPONSE | jq -r '.data.amount')"
  echo "Fee: $(echo $WITHDRAWAL_RESPONSE | jq -r '.data.fee')"
  echo "Net Amount: $(echo $WITHDRAWAL_RESPONSE | jq -r '.data.netAmount')"
else
  echo "❌ Withdrawal failed!"
  echo "Error: $(echo $WITHDRAWAL_RESPONSE | jq -r '.message')"
fi

echo ""
echo "================================"
echo "🔚 Test completed"
