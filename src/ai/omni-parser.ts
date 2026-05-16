export interface OmniParserResult {
  element_selector: string;
  confidence: number;
  bounding_box: { x: number; y: number; width: number; height: number };
}

export class OmniParser {
  private available: boolean = false;
  private endpoint?: string;

  constructor(config?: { endpoint?: string }) {
    this.endpoint = config?.endpoint;
  }

  async checkAvailability(): Promise<boolean> {
    if (!this.endpoint) {
      this.available = false;
      return false;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(this.endpoint, {
        method: 'HEAD',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      this.available = response.ok;
      return this.available;
    } catch {
      this.available = false;
      return false;
    }
  }

  async locateElement(screenshot: Buffer, description: string): Promise<OmniParserResult | null> {
    if (!this.available || !this.endpoint) {
      return null;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      const response = await fetch(`${this.endpoint}/locate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenshot: screenshot.toString('base64'),
          description,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        return null;
      }

      const data = await response.json() as OmniParserResult;
      return data;
    } catch {
      return null;
    }
  }

  isAvailable(): boolean {
    return this.available;
  }
}
