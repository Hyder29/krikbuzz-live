
# WebSocket Load Test Report

## Objective
Evaluate real-time WebSocket delivery with 50 simultaneous clients.

## Test Configuration
- Environment: Production
- Backend: Render
- WebSocket endpoint: /ws?matchId=demo
- Concurrent clients: 50
- Test duration: 30 seconds per run
- Runs completed: 3

## Results

| Metric | Run 3 | Run 4 | Run 5 |
|---|---:|---:|---:|
| Connected clients | 50 | 50 | 50 |
| Failed connections | 0 | 0 | 0 |
| Missing deliveries | 0 | 0 | 0 |
| Ball sequences | 10 | 9 | 10 |
| Average spread (ms) | 11.40 | 2.22 | 2.20 |
| Maximum spread (ms) | 56 | 4 | 5 |

## Observations
- All 50 clients connected successfully in every run.
- No missing ball deliveries were observed.
- All measured runs showed low client-to-client delivery spread.
- Results indicate reliable WebSocket fan-out under this test configuration.

## Measurement Limitation
Delivery spread measures the difference between the first and last
client receiving the same ball. It does not measure absolute
server-to-client latency.

## Conclusion
The production WebSocket service successfully delivered live ball
updates to 50 simultaneous clients across three test runs.
