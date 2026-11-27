import { Input, type InputProps } from "./Input";

export type AppInputProps = InputProps;

/** Named facade for new screens; `Input` remains the canonical implementation. */
export function AppInput(props: AppInputProps) {
  return <Input {...props} />;
}
