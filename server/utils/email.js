import emailjs from '@emailjs/nodejs';

/**
 * Sends a 6-digit OTP verification code to the given email via EmailJS.
 *
 * SECURITY: This runs on the SERVER (not the browser) so the code
 * is never exposed in the browser's Network tab.
 *
 * Dev fallback: If EmailJS env vars are missing (local testing without
 * EmailJS account), the code is printed to the console instead.
 *
 * EmailJS template must have:
 *   To Email  = {{to_email}}
 *   Body      = contains {{passcode}}
 *
 * @param {string} toEmail  - Recipient email address
 * @param {string} code     - Plain-text 6-digit code (NOT the hash)
 */
export async function sendVerificationCodeEmail(toEmail, code) {
    //   Dev fallback           ─
    if (!process.env.EMAILJS_PRIVATE_KEY || !process.env.EMAILJS_SERVICE_ID) {
        console.log(`\n[DEV LOGIN CODE] ${toEmail}  →  ${code}\n`);
        return;
    }

    //   Production: send via EmailJS server SDK    
    await emailjs.send(
        process.env.EMAILJS_SERVICE_ID,
        process.env.EMAILJS_TEMPLATE_ID,
        {
            to_email: toEmail,
            passcode: code,
            app_name:  'Progressa',
        },
        {
            publicKey:  process.env.EMAILJS_PUBLIC_KEY,
            privateKey: process.env.EMAILJS_PRIVATE_KEY,
        }
    );
}
