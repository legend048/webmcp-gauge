# WebMCP Gauge privacy policy

Effective December 4, 2026. This policy applies to WebMCP Gauge versions 1.0 and 1.1.

WebMCP Gauge processes data locally in your Chrome profile. The developer receives no browsing activity, tool inputs, tool responses or usage analytics. The extension contains no advertising, tracking services, AI providers or account system.

## Page access and tool calls

Opening Gauge grants temporary access to the selected tab. Gauge reads the current document address and the WebMCP tool definitions that the browser exposes. If the native API is unavailable, Gauge reads annotated form names, descriptions and declared field names. It does not read the values you have entered into those forms.

When you run a tool, Gauge passes the specified JSON input to that website’s tool through Chrome. The website controls what its tool does, including any network requests or changes to your account on that site. Its privacy policy governs its handling of the request. Gauge displays the response locally.

## Storage and deletion

Current responses and unsaved inputs are held in the inspector’s memory. Closing the inspector clears them. Selecting **Save test** stores the test name, website origin, tool name, input and any assertion you supply in local extension storage. Selecting **Save baseline** stores the origin, URL path, time and tool definitions. Gauge does not sync these records to other devices.

Delete a test from **Saved tests** or remove the page snapshot with **Delete baseline**. Removing the extension clears all its local extension storage.

The developer of WebMCP Gauge is [legend048 on GitHub](https://github.com/legend048).
