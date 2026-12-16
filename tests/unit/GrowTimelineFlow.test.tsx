import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

import GrowTimelineFlow from "@/components/grows/GrowTimelineFlow";

describe("GrowTimelineFlow", () => {
  it("preserves every point in a reversed 100-entry history and keeps selection by ID on refresh", async () => {
    const events = Array.from({ length: 100 }, (_, index) => ({
      id: `history-${index + 1}`,
      title: `History ${index + 1}`,
      timestamp: new Date(Date.UTC(2026, 0, index + 1, 12)).toISOString(),
      summary: `Saved detail ${index + 1}`
    }));
    const screen = await render(<GrowTimelineFlow events={[...events].reverse()} />);
    expect(screen.getAllByLabelText(/^Open timeline entry /)).toHaveLength(100);
    expect(screen.getByText("Saved detail 100")).toBeTruthy();
    for (const point of [1, 50, 100]) {
      const button = screen.getByLabelText(
        `Open timeline entry ${point}: History ${point}`
      );
      await fireEvent.press(button);
      expect(button.props.accessibilityState).toEqual({ selected: true });
      expect(screen.getByText(`Saved detail ${point}`)).toBeTruthy();
      expect(screen.getByText(`POINT ${point}`)).toBeTruthy();
    }
    await screen.rerender(<GrowTimelineFlow events={events.map((event) => ({ ...event }))} />);
    expect(screen.getByText("Saved detail 100")).toBeTruthy();
    await screen.rerender(<GrowTimelineFlow events={events.slice(0, 99)} />);
    expect(screen.getByText("Saved detail 99")).toBeTruthy();
    expect(screen.queryByText("Saved detail 100")).toBeNull();
    await screen.rerender(<GrowTimelineFlow events={[]} />);
    expect(
      screen.getByText("No milestones are available for this visual timeline.")
    ).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("follows the latest event until a grower selects an older one, and can resume following", async () => {
    const events = [1, 2, 3, 4].map((n) => ({
      id: String(n),
      title: `Grow update ${n}`,
      timestamp: `2026-08-0${n}`,
      summary: `Journal note ${n}`
    }));
    const screen = await render(<GrowTimelineFlow events={[]} />);
    await screen.rerender(<GrowTimelineFlow events={events.slice(0, 2)} />);
    expect(screen.getByText("Journal note 2")).toBeTruthy();
    await screen.rerender(<GrowTimelineFlow events={events.slice(0, 3)} />);
    expect(screen.getByText("Journal note 3")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Open timeline entry 2: Grow update 2"));
    await screen.rerender(<GrowTimelineFlow events={[...events].reverse()} />);
    expect(screen.getByText("Journal note 2")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show latest timeline entry" }));
    expect(screen.getByText("Journal note 4")).toBeTruthy();
    await screen.rerender(<GrowTimelineFlow events={events.slice(0, 1)} />);
    expect(screen.getByText("Journal note 1")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Show latest timeline entry" })
    ).toBeNull();
  });

  it("honors a featured point when the data arrive and falls back to the newest visible point", async () => {
    const events = [1, 2, 3].map((n) => ({
      id: String(n),
      title: `Point ${n}`,
      timestamp: `2026-08-0${n}`
    }));
    const screen = await render(<GrowTimelineFlow events={[]} initialEventId="2" />);
    await screen.rerender(<GrowTimelineFlow events={events} initialEventId="2" />);
    expect(screen.getByLabelText("Selected timeline entry: Point 2")).toBeTruthy();
    await screen.rerender(
      <GrowTimelineFlow events={[events[0], events[2]]} initialEventId="2" />
    );
    expect(screen.getByLabelText("Selected timeline entry: Point 3")).toBeTruthy();
  });

  it("lets the heading wrap beside a stable count while long timelines keep every point selectable", async () => {
    const events = Array.from({ length: 40 }, (_, index) => ({
      id: `point-${index}`,
      title: `Milestone ${index + 1}`,
      timestamp: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
      summary: `Detail for milestone ${index + 1}`
    }));
    const screen = await render(<GrowTimelineFlow events={events} />);
    expect(
      StyleSheet.flatten(screen.getByTestId("grow-timeline-heading-copy").props.style)
    ).toMatchObject({
      flex: 1,
      minWidth: 0
    });
    expect(StyleSheet.flatten(screen.getByText("40 points").props.style)).toMatchObject({
      flexShrink: 0
    });
    await fireEvent.press(screen.getByLabelText("Open timeline entry 40: Milestone 40"));
    expect(screen.getByText("Detail for milestone 40")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Open timeline entry 1: Milestone 1"));
    expect(screen.getByText("Detail for milestone 1")).toBeTruthy();
  });

  it("scrolls horizontally and opens another point's full detail and photo", async () => {
    const screen = await render(
      <GrowTimelineFlow
        events={[
          {
            id: "event-1",
            title: "Seedling established",
            summary: "First saved detail",
            timestamp: "2026-08-01T12:00:00.000Z"
          },
          {
            id: "event-2",
            title: "Flowering photo",
            summary: "Second saved detail",
            timestamp: "2026-08-08T12:00:00.000Z",
            photos: ["/uploads/public-field-observations/flowering.jpg"]
          }
        ]}
      />
    );

    expect(screen.getByLabelText("Chronological grow milestones").props.horizontal).toBe(
      true
    );
    expect(
      screen.getByLabelText("Selected timeline entry: Flowering photo")
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Open timeline entry 1: Seedling established"));
    expect(screen.getByText("First saved detail")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Open timeline entry 2: Flowering photo"));

    const selected = screen.getByLabelText("Selected timeline entry: Flowering photo");
    expect(selected).toBeTruthy();
    expect(screen.getByText("Second saved detail")).toBeTruthy();
    expect(screen.getByLabelText("Photo 1 for Flowering photo")).toBeTruthy();
    expect(
      screen.queryByLabelText("Selected timeline entry: Seedling established")
    ).toBeNull();
  });

  it("keeps midnight UTC calendar dates on the selected day and sorts by display time", async () => {
    const calendarDate = new Date(2026, 8, 1);
    const priorEvening = new Date(calendarDate.getTime() - 30 * 60 * 1000);
    const dateFormat: Intl.DateTimeFormatOptions = {
      month: "short",
      day: "numeric",
      year: "numeric"
    };
    const calendarLabel = calendarDate.toLocaleDateString(undefined, dateFormat);
    const priorEveningLabel = priorEvening.toLocaleDateString(undefined, dateFormat);
    const screen = await render(
      <GrowTimelineFlow
        events={[
          {
            id: "calendar-day",
            title: "Calendar day",
            timestamp: "2026-09-01T00:00:00.000Z"
          },
          {
            id: "instant-before-calendar-day",
            title: "Late prior evening",
            timestamp: priorEvening.toISOString()
          }
        ]}
      />
    );

    expect(screen.getAllByText(calendarLabel)).toHaveLength(2);
    expect(screen.getAllByText(priorEveningLabel)).toHaveLength(1);
    expect(
      screen.getByLabelText("Open timeline entry 1: Late prior evening")
    ).toBeTruthy();
    expect(screen.getByLabelText("Open timeline entry 2: Calendar day")).toBeTruthy();
  });
});
