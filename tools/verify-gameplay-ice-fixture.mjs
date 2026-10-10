// Optional browser-test fixture: use a configured public temporary ICE endpoint
// when the local dev server has no TURN environment. No provider token is read
// or written here. Unset DANANG_TEST_ICE_URL to exercise the local endpoint.
export async function installIceFixture(page) {
  const endpoint = process.env.DANANG_TEST_ICE_URL;
  if (!endpoint) return;
  await page.route('**/api/ice', async (route) => {
    const response = await fetch(endpoint);
    await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
  });
}
