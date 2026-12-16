import React from "react";
import { Linking } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

import PaymentHelpDialog from "@/components/PaymentHelpDialog";

describe("PaymentHelpDialog", () => {
  beforeEach(() => {
    jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("uses the GrowPath billing inbox for payment help", async () => {
    const onClose = jest.fn();
    const screen = await render(<PaymentHelpDialog onClose={onClose} />);

    expect(screen.getByText("Payment Issues Help")).toBeTruthy();
    expect(screen.getByText("billing@growpathai.com")).toBeTruthy();
    expect(screen.queryByText("admin@growpath.ai")).toBeNull();

    await fireEvent.press(screen.getByText("Email Support"));

    expect(Linking.openURL).toHaveBeenCalledWith(
      "mailto:billing@growpathai.com?subject=Payment%20Issue"
    );

    await fireEvent.press(screen.getByText("Close"));
    expect(onClose).toHaveBeenCalled();
  });
});
