// Self-contained so the same test can run in a disposable Node sandbox.
const http = require("node:http");
const assert = require("node:assert/strict");
async function run() {
  const server = http.createServer((req, res) => {
    const total = 1299;
    const payload =
      req.url === "/v2.8" ? { amount: total } : { amountCents: total };
    if (!Number.isInteger(payload.amountCents)) {
      res.writeHead(500);
      res.end("Missing amountCents");
      return;
    }
    res.end("Payment accepted");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    for (const release of ["v2.8", "v2.7"]) {
      const response = await fetch(
        "http://127.0.0.1:" + server.address().port + "/" + release,
        { method: "POST" },
      );
      console.log(
        release +
          " · HTTP " +
          response.status +
          " · " +
          (await response.text()),
      );
      assert.equal(response.status, release === "v2.8" ? 500 : 200);
    }
  } finally {
    server.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
