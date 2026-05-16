declare module 'pngjs' {
  export class PNG {
    static sync: {
      read(buffer: Buffer): PNG;
      write(png: PNG): Buffer;
    };
    constructor(options: { width: number; height: number });
    data: Buffer;
    width: number;
    height: number;
  }
}

declare module 'pixelmatch' {
  export default function pixelmatch(
    img1: Buffer,
    img2: Buffer,
    output: Buffer,
    width: number,
    height: number,
    options?: { threshold?: number }
  ): number;
}
