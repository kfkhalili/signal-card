import type { Meta, StoryObj } from "@storybook/nextjs";
import { GrossMargin } from "./GrossMargin";

const meta = {
  title: "Symbol/GrossMargin",
  component: GrossMargin,
  args: { margin: 0.275, loading: false, learnerId: "demo" },
  decorators: [
    (Story) => <div className="max-w-sm rounded-lg border bg-card p-4"><Story /></div>,
  ],
} satisfies Meta<typeof GrossMargin>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Example: Story = {};
export const Zero: Story = { args: { margin: 0 } };
export const Loss: Story = { args: { margin: -0.105 } };
export const Loading: Story = { args: { loading: true, margin: null } };
export const Missing: Story = { args: { margin: null } };
