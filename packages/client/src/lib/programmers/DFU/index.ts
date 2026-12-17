import base64 from "base64-js";
import type { Programmer } from "$domain/robots.types";
import SerialState, { type LeaphyPort } from "$state/serial.svelte";
import USBRequestState from "$state/upload.svelte";
import { delay } from "../utils";
import { dfu } from "./dfu";

export default class DFU implements Programmer {
	async upload(port: LeaphyPort, response: Record<string, string>) {
		await port.close();

		const sketch = base64.toByteArray(response.sketch);

		const device = await USBRequestState.request();
		const interfaces = dfu.Device.findDeviceDfuInterfaces(device);
		if (interfaces.length === 0) {
			throw new Error("No DFU interfaces found");
		}

		const dfuDevice = new dfu.Device(device, interfaces[0]);
		const result = await Promise.race([
			dfuDevice.open(),
			new Promise<string>((resolve) =>
				setTimeout(() => resolve("timeout"), 1000),
			),
		]);
		if (result === "timeout") {
			throw new Error(
				"Unable to connect to device, you might need to install drivers",
			);
		}

		await dfuDevice.do_download(4096, sketch.buffer as ArrayBuffer, true);
		await dfuDevice.detach();
		await device.close();

		// Device is about to reset, if we reconnect immediately the esp will just disconnect again
		await delay(100);
		// The board comes back as a new serial port: use it, so the serial monitor and
		// debugger keep listening without the student reconnecting by hand
		SerialState.adopt(await SerialState.reconnect());
	}
}
