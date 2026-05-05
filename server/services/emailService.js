const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.NODEMAILER_USER, pass: process.env.NODEMAILER_PASS }
});

async function sendEmail({ to, subject, html }) {
  return transporter.sendMail({
    from: `ManualAI <${process.env.NODEMAILER_USER}>`,
    to, subject, html
  });
}

module.exports = { sendEmail };
