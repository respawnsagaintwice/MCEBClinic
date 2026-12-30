# Clinic Ready MH — Live Prototype

Trilingual rate board (Marathi/Hindi/English), live OPD token queue, exact-amount UPI QR billing, and S3 presigned consent PDFs on AWS (`ap-south-1`).

## Architecture

- **Frontend (`frontend/`)**: React + Vite (`qrcode`, `pdf-lib`) hosted on AWS Amplify (`VITE_API_URL` env var).
- **Backend (`backend/`)**: AWS Lambda (`nodejs24.x`, pure ESM + `async/await`) behind HTTP API Gateway (`ClinicHttpApi`).
- **Storage**: Single-table DynamoDB (`PAY_PER_REQUEST`) + private encrypted S3 bucket for browser-signed consent PDFs via presigned URLs.

## Local Setup & Deploy

1. **Backend (AWS SAM in `ap-south-1`)**:
   ```powershell
   sam build
   sam deploy --guided --region ap-south-1
   ```
2. **Frontend**:
   ```powershell
   cd frontend
   npm install
   # Set VITE_API_URL=<ApiUrl from SAM output> in frontend/.env.local
   npm run dev
   ```
