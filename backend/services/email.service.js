const nodemailer = require('nodemailer');

function isEmailConfigured() {
  return Boolean(
    process.env.SMTP_HOST
    && process.env.SMTP_USER
    && process.env.SMTP_PASSWORD
    && process.env.FRONTEND_URL
    && process.env.EMAIL_FROM,
  );
}

async function sendPasswordResetEmail(email, token) {
  if (!isEmailConfigured()) {
    throw Object.assign(new Error('Password reset email is not configured'), { statusCode: 503 });
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
  const resetUrl = new URL('/reset-password', process.env.FRONTEND_URL);
  resetUrl.searchParams.set('token', token);

  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: 'Reset your Northstar Store password',
    text: `Use this link within 15 minutes to reset your password: ${resetUrl.toString()}`,
    html: `<p>Use the link below within 15 minutes to reset your Northstar Store password.</p><p><a href="${resetUrl.toString()}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}

module.exports = { isEmailConfigured, sendPasswordResetEmail };
