export interface Message { to: string; subject: string; text: string }
export interface EmailProvider { send(message: Message): Promise<void> }

export class ResendEmailProvider implements EmailProvider {
  async send(message: Message) {
    const from = process.env.EMAIL_FROM;
    const key = process.env.RESEND_API_KEY;
    if (!from || !key) throw new Error('Email delivery is not configured');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...message, from }), signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Email delivery failed');
  }
}

export class MemoryEmailProvider implements EmailProvider {
  message?: Message;
  async send(message: Message) {
    this.message = message;
  }
}
