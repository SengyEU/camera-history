#!/usr/bin/env node
import { readFileSync } from "node:fs";
import nodemailer from "nodemailer";

const ROOT = "/home/ubuntu/camera-history";
const env = {};
for (const line of readFileSync(`${ROOT}/.env`, "utf8").split("\n")) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
}

const subject = process.argv[2] ?? "Camera History backup";
const body = process.argv[3] ?? "";
const to = env.CONTACT_TO || "marek@camera-history.com";

if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
  console.error("SMTP is not configured");
  process.exit(1);
}

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: Number(env.SMTP_PORT ?? "465"),
  secure: env.SMTP_SECURE !== "false",
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  connectionTimeout: 15_000,
  greetingTimeout: 15_000,
  socketTimeout: 20_000,
});

try {
  await transport.sendMail({
    from: env.SMTP_FROM || "Camera History <noreply@camera-history.com>",
    to,
    subject: `[Camera History backup] ${subject}`,
    text: `${body}\n\n— Camera History backup\n${new Date().toISOString()}\n`,
  });
  console.log(`notified ${to}`);
} catch (error) {
  console.error("notification failed", error instanceof Error ? error.message : error);
  process.exit(1);
}
