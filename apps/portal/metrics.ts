/** OBS-014 / OBS-015 / OBS-017: Theo dõi thời gian phản hồi API, lượt mở lab và tỉ lệ giải. */
export class PortalMetrics {
  private reqCount = 0;
  private totalLatencyMs = 0;

  recordRequest(durationMs: number): void {
    this.reqCount += 1;
    this.totalLatencyMs += durationMs;
  }

  snapshot() {
    return {
      requestCount: this.reqCount,
      avgLatencyMs: this.reqCount
        ? Math.round((this.totalLatencyMs / this.reqCount) * 100) / 100
        : 0,
    };
  }
}
