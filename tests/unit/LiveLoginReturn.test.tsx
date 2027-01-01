import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import LoginScreen from "@/app/login";

const mockLogin = jest.fn().mockResolvedValue(undefined);
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockNext = "/live-session?sessionId=507f191e810c19729de86001";

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ isAuthed: false, user: null, login: mockLogin })
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ next: mockNext }),
  useRouter: () => ({ replace: mockReplace, push: mockPush })
}));

it("returns once to the shared Live after an explicit login", async () => {
  const ui = await render(<LoginScreen />);
  expect(mockReplace).not.toHaveBeenCalled();
  await fireEvent.changeText(ui.getByLabelText("Email address"), "viewer@example.invalid");
  await fireEvent.changeText(ui.getByLabelText("Password"), "synthetic-input");
  await act(async () => { fireEvent.press(ui.getByLabelText("Sign in")); });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(mockNext));
  expect(mockLogin).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledTimes(1);
});

it("keeps the Live out of registration state", async () => {
  const ui = await render(<LoginScreen />);
  await fireEvent.press(ui.getByLabelText("Create account"));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/register", params: undefined });
});
