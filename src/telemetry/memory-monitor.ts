export interface MemorySnapshot {
  timestamp: number;
  heapUsed_mb: number;
  heapTotal_mb: number;
  rss_mb: number;
  external_mb: number;
}

export class MemoryMonitor {
  private snapshots: MemorySnapshot[];
  private peakHeapMb: number;
  private intervalId: NodeJS.Timeout | null;
  private readonly MEMORY_LIMIT_MB = 2048;
  private readonly MAX_SNAPSHOTS = 500;

  constructor() {
    this.snapshots = [];
    this.peakHeapMb = 0;
    this.intervalId = null;
  }

  takeSnapshot(): MemorySnapshot {
    const mem = process.memoryUsage();
    const snapshot: MemorySnapshot = {
      timestamp: Date.now(),
      heapUsed_mb: mem.heapUsed / (1024 * 1024),
      heapTotal_mb: mem.heapTotal / (1024 * 1024),
      rss_mb: mem.rss / (1024 * 1024),
      external_mb: mem.external / (1024 * 1024),
    };
    if (this.snapshots.length >= this.MAX_SNAPSHOTS) {
      this.snapshots.shift();
    }
    this.snapshots.push(snapshot);
    if (snapshot.heapUsed_mb > this.peakHeapMb) {
      this.peakHeapMb = snapshot.heapUsed_mb;
    }
    return snapshot;
  }

  startMonitoring(intervalMs: number = 1000): void {
    this.stopMonitoring();
    this.takeSnapshot();
    this.intervalId = setInterval(() => {
      this.takeSnapshot();
    }, intervalMs);
  }

  stopMonitoring(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  getPeak(): number {
    return this.peakHeapMb;
  }

  getSnapshots(): MemorySnapshot[] {
    return [...this.snapshots];
  }

  isWithinLimit(): boolean {
    return this.peakHeapMb <= this.MEMORY_LIMIT_MB;
  }

  getGrowthRate(): number {
    if (this.snapshots.length < 2) {
      return 0;
    }
    const first = this.snapshots[0];
    const last = this.snapshots[this.snapshots.length - 1];
    const timeDiffSec = (last.timestamp - first.timestamp) / 1000;
    if (timeDiffSec === 0) {
      return 0;
    }
    return (last.heapUsed_mb - first.heapUsed_mb) / timeDiffSec;
  }

  reset(): void {
    this.stopMonitoring();
    this.snapshots = [];
    this.peakHeapMb = 0;
  }
}
