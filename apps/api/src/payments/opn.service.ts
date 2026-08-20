import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface OpnSource {
  id: string;
  scannable_code?: { image?: { download_uri?: string } };
}

export interface OpnCharge {
  id: string;
  amount: number;
  currency: string;
  status: string;
  paid: boolean;
  source?: OpnSource;
  metadata?: Record<string, string>;
}

@Injectable()
export class OpnService {
  private readonly publicKey: string;
  private readonly secretKey: string;

  constructor(config: ConfigService) {
    this.publicKey = config.get<string>('OPN_PUBLIC_KEY', '');
    this.secretKey = config.get<string>('OPN_SECRET_KEY', '');
  }

  async createPromptPay(input: { paymentId: string; giftId: string; amountSatang: number }): Promise<{ chargeId: string; qrCodeUrl: string | null }> {
    this.assertTestMode();
    const source = await this.post<OpnSource>('https://api.omise.co/sources', this.publicKey, {
      type: 'promptpay',
      amount: String(input.amountSatang),
      currency: 'THB',
    });
    const charge = await this.post<OpnCharge>('https://api.omise.co/charges', this.secretKey, {
      amount: String(input.amountSatang),
      currency: 'THB',
      source: source.id,
      description: `ApoRaviz Gift ${input.giftId}`,
      'metadata[gift_id]': input.giftId,
      'metadata[payment_id]': input.paymentId,
    });
    return {
      chargeId: charge.id,
      qrCodeUrl: charge.source?.scannable_code?.image?.download_uri ?? source.scannable_code?.image?.download_uri ?? null,
    };
  }

  async getCharge(chargeId: string): Promise<OpnCharge> {
    this.assertTestMode();
    const response = await fetch(`https://api.omise.co/charges/${encodeURIComponent(chargeId)}`, {
      headers: { Authorization: basic(this.secretKey) },
    });
    if (!response.ok) throw new BadGatewayException(`Opn charge lookup failed (${response.status})`);
    return (await response.json()) as OpnCharge;
  }

  isTestConfigured(): boolean {
    return this.publicKey.startsWith('pkey_test_') && this.secretKey.startsWith('skey_test_');
  }

  private async post<T>(url: string, key: string, values: Record<string, string>): Promise<T> {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: basic(key),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(values),
    });
    if (!response.ok) {
      const details = await response.text();
      throw new BadGatewayException(`Opn request failed (${response.status}): ${details.slice(0, 300)}`);
    }
    return (await response.json()) as T;
  }

  private assertTestMode(): void {
    if (!this.isTestConfigured()) {
      throw new ServiceUnavailableException('Only Opn test keys are allowed in this MVP');
    }
  }
}

function basic(key: string): string {
  return `Basic ${Buffer.from(`${key}:`).toString('base64')}`;
}
