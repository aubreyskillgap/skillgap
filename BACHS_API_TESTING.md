# Bachs Payment Gateway API Testing Guide

## Overview

This guide provides instructions for testing the Bachs payment gateway integration using the Postman collection created for this project.

## Postman Collection Details

**Collection Name:** Bachs Payment Gateway API Tests  
**Collection ID:** 008e77a6-2f6d-434a-a19a-2601122e189e  
**Environment:** Bachs Gateway Test Environment  
**Environment ID:** 141cf2cc-b4ab-4411-b4f7-2c2d9005235f

## Setup Instructions

### 1. Access the Collection

The collection has been created in your Postman workspace: **Arthur's Workspace**

You can access it at:
- Workspace URL: https://www.postman.com/workspace/d0d4837a-3ee0-4191-8349-bbf7fbaa90b2
- Or through your Postman desktop app

### 2. Configure Environment Variables

Update the following variables in the **Bachs Gateway Test Environment**:

| Variable | Description | Example Value |
|----------|-------------|---------------|
| `base_url` | Your API server URL | `http://localhost:3000` or `https://api.yourapp.com` |
| `bachs_secret_key` | Bachs API secret key | Get from Bachs dashboard |
| `checkout_session_id` | Auto-populated after creating checkout | (auto-filled) |
| `payout_id` | Auto-populated after creating payout | (auto-filled) |

### 3. Configure API Server

Ensure your NestJS API server is running with the Bachs gateway properly configured in the environment:

```env
BACHS_PUBLIC_KEY=your_public_key
BACHS_SECRET_KEY=your_secret_key
BACHS_WEBHOOK_SECRET=your_webhook_secret
```

## API Endpoints

### 1. Create Checkout Session

**Endpoint:** `POST {{base_url}}/api/payments/bachs/checkout`

**Purpose:** Initiates a new payment checkout session

**Request Body:**
```json
{
  "amount": 100000,
  "currency": "NGN",
  "metadata": {
    "userId": "test-user-123",
    "contestId": "contest-456"
  },
  "callbackUrl": "https://api.example.com/payments/bachs/webhook"
}
```

**Expected Response:**
```json
{
  "checkout_id": "checkout_abc123",
  "checkout_url": "https://checkout.bachs.com/session/checkout_abc123",
  "status": "pending",
  "amount": "100000",
  "currency": "NGN"
}
```

**Testing Steps:**
1. Update the `amount` to test different payment amounts
2. Modify `metadata` with relevant user/contest IDs
3. Send the request
4. Copy the `checkout_id` from response (auto-saved to environment variable)
5. Use the `checkout_url` to test the actual payment flow in a browser

---

### 2. Verify Checkout Session

**Endpoint:** `GET {{base_url}}/api/payments/bachs/checkout/:sessionId`

**Purpose:** Retrieves the current status of a checkout session

**Path Variables:**
- `sessionId`: The checkout session ID (use `{{checkout_session_id}}` variable)

**Expected Response:**
```json
{
  "checkout_id": "checkout_abc123",
  "status": "completed",
  "amount": "100000",
  "currency": "NGN",
  "metadata": { ... }
}
```

**Testing Steps:**
1. First create a checkout session (see endpoint #1)
2. Update the `sessionId` path variable with the checkout ID
3. Send the request to check the status
4. Verify status changes (pending → processing → completed/failed)

---

### 3. Process Webhook

**Endpoint:** `POST {{base_url}}/api/payments/bachs/webhook`

**Purpose:** Receives webhook notifications from Bachs for payment events

**Headers:**
- `Content-Type`: application/json
- `x-bachs-signature`: Webhook signature for verification

**Request Body:**
```json
{
  "event": "checkout.success",
  "data": {
    "checkout_id": "checkout_session_id",
    "status": "completed",
    "amount": "100000",
    "currency": "NGN"
  }
}
```

**Testing Steps:**
1. **For Testing Without Valid Signature:**
   - Temporarily disable webhook verification in the gateway code
   - Send the webhook payload to test business logic
   
2. **For Production Testing:**
   - Use Bachs webhook testing tools in their dashboard
   - Or use ngrok to expose your local server: `ngrok http 3000`
   - Configure the ngrok URL in Bachs dashboard webhook settings
   - Trigger a real payment to receive authentic webhooks

**Important:** The webhook signature verification requires the `BACHS_WEBHOOK_SECRET` to be properly configured.

---

### 4. Create Payout

**Endpoint:** `POST {{base_url}}/api/payments/bachs/payout`

**Purpose:** Initiates a payout (withdrawal) to a bank account

**Request Body:**
```json
{
  "amount": 50000,
  "currency": "NGN",
  "destination": {
    "accountNumber": "0123456789",
    "accountName": "Test User",
    "bankCode": "058"
  },
  "metadata": {
    "userId": "test-user-123",
    "withdrawalId": "withdrawal-789"
  }
}
```

**Expected Response:**
```json
{
  "payout_id": "payout_xyz789",
  "status": "pending",
  "amount": "50000",
  "currency": "NGN",
  "destination": {
    "account_number": "0123456789",
    "bank_code": "058"
  }
}
```

**Testing Steps:**
1. First get a valid bank code using the "Get Banks List" endpoint
2. Optionally resolve the account using "Resolve Bank Account" endpoint
3. Update the `accountNumber` and `bankCode` with test values
4. Send the request
5. Copy the `payout_id` from response (auto-saved to environment variable)

**Note:** Use test bank account numbers provided by Bachs for sandbox testing.

---

### 5. Verify Payout

**Endpoint:** `GET {{base_url}}/api/payments/bachs/payout/:payoutId`

**Purpose:** Retrieves the current status of a payout

**Path Variables:**
- `payoutId`: The payout ID (use `{{payout_id}}` variable)

**Expected Response:**
```json
{
  "payout_id": "payout_xyz789",
  "status": "completed",
  "amount": "50000",
  "currency": "NGN",
  "destination": { ... }
}
```

**Testing Steps:**
1. First create a payout (see endpoint #4)
2. Update the `payoutId` path variable with the payout ID
3. Send the request to check the status
4. Monitor status changes (pending → processing → completed/failed)

---

### 6. Get Banks List

**Endpoint:** `GET {{base_url}}/api/payments/bachs/banks?country=NG`

**Purpose:** Retrieves list of supported banks for a specific country

**Query Parameters:**
- `country`: Country code (e.g., "NG" for Nigeria, "GH" for Ghana)

**Expected Response:**
```json
{
  "banks": [
    {
      "bank_code": "058",
      "bank_name": "GTBank",
      "country": "NG"
    },
    {
      "bank_code": "044",
      "bank_name": "Access Bank",
      "country": "NG"
    }
  ],
  "country": "NG"
}
```

**Testing Steps:**
1. Send the request with country=NG
2. Review the list of banks and their codes
3. Use the bank codes in payout requests
4. Test with different country codes (NG, GH, etc.)

---

### 7. Resolve Bank Account

**Endpoint:** `POST {{base_url}}/api/payments/bachs/resolve-account`

**Purpose:** Verifies and retrieves the account name for a given account number and bank

**Request Body:**
```json
{
  "accountNumber": "0123456789",
  "bankCode": "058"
}
```

**Expected Response:**
```json
{
  "resolved": true,
  "accountNumber": "0123456789",
  "accountName": "John Doe",
  "bankCode": "058"
}
```

**Testing Steps:**
1. Get a valid bank code from "Get Banks List" endpoint
2. Use a test account number (get from Bachs sandbox documentation)
3. Send the request
4. Verify the account name matches expected value
5. Use this endpoint before creating payouts to validate destination accounts

---

## Testing Workflow

### Complete Payment Flow Test

1. **Setup:**
   - Start your API server
   - Ensure Bachs credentials are configured
   - Select the "Bachs Gateway Test Environment" in Postman

2. **Test Checkout (Payment In):**
   ```
   Step 1: Create Checkout Session
   Step 2: Copy the checkout_url from response
   Step 3: Open checkout_url in browser and complete payment
   Step 4: Verify Checkout Session to confirm status = "completed"
   Step 5: Check webhook endpoint received notification
   ```

3. **Test Payout (Payment Out):**
   ```
   Step 1: Get Banks List (country=NG)
   Step 2: Resolve Bank Account to verify test account
   Step 3: Create Payout with verified account details
   Step 4: Verify Payout to monitor status changes
   ```

### Webhook Testing Workflow

For local development webhook testing:

1. **Install ngrok:**
   ```bash
   # Download from https://ngrok.com/download
   ngrok http 3000
   ```

2. **Configure Bachs Dashboard:**
   - Log into Bachs dashboard
   - Go to Webhooks settings
   - Add webhook URL: `https://your-ngrok-url.ngrok.io/api/payments/bachs/webhook`

3. **Test Webhook:**
   - Create a checkout session using Postman
   - Complete payment through the checkout URL
   - Monitor your API logs to see webhook received
   - Verify webhook signature validation works

---

## Error Handling Test Cases

### Test Invalid Requests

1. **Invalid Amount:**
   ```json
   { "amount": -1000, "currency": "NGN" }
   ```
   Expected: 400 Bad Request

2. **Invalid Currency:**
   ```json
   { "amount": 1000, "currency": "INVALID" }
   ```
   Expected: 400 Bad Request

3. **Invalid Bank Code:**
   ```json
   { "accountNumber": "0123456789", "bankCode": "999" }
   ```
   Expected: 400 Bad Request or account not resolved

4. **Missing Required Fields:**
   ```json
   { "amount": 1000 }
   ```
   Expected: 400 Bad Request

### Test Authentication

1. **Missing API Keys:**
   - Remove BACHS_SECRET_KEY from environment
   - Attempt any API call
   - Expected: 500 Internal Server Error or configuration error

2. **Invalid Webhook Signature:**
   - Send webhook with invalid `x-bachs-signature` header
   - Expected: 401 Unauthorized or webhook rejected

---

## Monitoring and Debugging

### API Server Logs

Monitor your NestJS application logs for:
- Bachs SDK initialization messages
- Webhook signature verification results
- API call success/failure logs
- Error stack traces

### Postman Console

Enable Postman Console (View → Show Postman Console) to see:
- Request/response headers
- Request/response bodies
- Network timing information
- JavaScript errors in pre-request/test scripts

### Bachs Dashboard

Check the Bachs dashboard for:
- Real-time transaction status
- Webhook delivery logs
- API usage statistics
- Error reports

---

## Automated Testing (Optional)

You can add test scripts to each request in Postman for automated testing:

### Example Test Script for Create Checkout:

```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response has checkout_id", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData).to.have.property('checkout_id');
    pm.environment.set("checkout_session_id", jsonData.checkout_id);
});

pm.test("Amount is correct", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.amount).to.eql("100000");
});
```

### Running Automated Tests:

1. Add test scripts to each request
2. Use Collection Runner to run all tests sequentially
3. View test results summary
4. Export results for CI/CD integration

---

## Troubleshooting

### Common Issues

1. **"Command not found: nest"**
   - Solution: Use `npx nest build api` instead of `nest build api`

2. **"Cannot read property 'checkout_id' of undefined"**
   - Solution: Verify Bachs SDK is properly initialized
   - Check API credentials are correct

3. **"Webhook signature verification failed"**
   - Solution: Verify BACHS_WEBHOOK_SECRET matches Bachs dashboard
   - Check x-bachs-signature header is present

4. **"Bank code not found"**
   - Solution: Use "Get Banks List" endpoint to get valid codes
   - Ensure country parameter matches bank location

5. **"TypeScript compilation errors"**
   - Solution: Check bachs.gateway.ts matches PaymentGateway interface
   - Verify @bachs/node SDK types are correct

---

## Next Steps

1. **Run Build Verification:**
   ```bash
   npx nest build api
   ```

2. **Start API Server:**
   ```bash
   npm run start:dev
   ```

3. **Import Collection:**
   - Open Postman
   - Navigate to Arthur's Workspace
   - Find "Bachs Payment Gateway API Tests" collection

4. **Configure Environment:**
   - Select "Bachs Gateway Test Environment"
   - Update `base_url` and `bachs_secret_key`

5. **Run Tests:**
   - Follow the testing workflow above
   - Monitor logs and responses
   - Report any issues found

---

## Support

For issues related to:
- **Bachs SDK:** Check Bachs documentation at https://docs.bachs.com
- **NestJS Integration:** Review NestJS documentation
- **This Implementation:** Refer to the code in `apps/api/src/modules/payments/gateways/bachs.gateway.ts`

---

**Last Updated:** November 2026  
**Collection Version:** 1.0  
**API Version:** Compatible with @bachs/node SDK
