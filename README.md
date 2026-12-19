# Stream paid messages

Viewer scans QR -> pays on your site (Razorpay) -> message shows on your live stream.

Pages: `/` pay page, `/overlay` for OBS, `/admin` hide panel + QR code.

## Setup (in order)
1. Supabase: SQL Editor -> paste `supabase/schema.sql` (replace YOUR_ADMIN_EMAIL, it appears 3 times) -> Run.
2. Supabase: Authentication -> Users -> Add user (your email + password). Turn off public sign ups in Authentication settings.
3. Install the Supabase CLI, then:
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase secrets set RAZORPAY_KEY_ID=rzp_test_xxx RAZORPAY_KEY_SECRET=xxx RAZORPAY_WEBHOOK_SECRET=xxx
   supabase functions deploy create-order
   supabase functions deploy razorpay-webhook --no-verify-jwt
4. Razorpay Dashboard -> Settings -> Webhooks -> URL: https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-webhook
   Secret = same as RAZORPAY_WEBHOOK_SECRET. Event: payment.captured.
5. Copy `.env.example` to `.env`, fill in the Project URL and anon key (Supabase -> Settings -> API).
6. npm install && npm run dev  (test with Razorpay test mode)
7. Deploy: push to GitHub, import on Vercel, add the two VITE_ env vars. Add your domain.
8. OBS: Sources -> Browser -> URL https://yoursite.com/overlay, width 1920, height 1080.
9. Go live: switch Razorpay to live keys, update the 3 Supabase secrets, create the webhook again in live mode.
