import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  let body: { url?: string; payload?: Record<string, unknown> } = {};
  try {
    body = (await request.json()) as { url?: string; payload?: Record<string, unknown> };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const webhookUrl = body.url?.trim();
  if (!webhookUrl) {
    return NextResponse.json({ error: 'Webhook URL is required' }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(webhookUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new Error('Only http/https URLs are supported');
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid webhook URL' },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AtherSmartChargingWebhook/1.0',
      },
      body: JSON.stringify(
        body.payload ?? {
          event: 'ather_charge_limit_reached',
          timestamp: new Date().toISOString(),
        }
      ),
    });

    return NextResponse.json({
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        status: 502,
        error: err instanceof Error ? err.message : 'Failed to deliver webhook',
      },
      { status: 200 }
    );
  }
}
