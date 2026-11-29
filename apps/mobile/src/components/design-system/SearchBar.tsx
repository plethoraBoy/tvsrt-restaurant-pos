import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Text } from "react-native";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { Input, type InputProps } from "./Input";
import { PressableScale } from "./primitives";

export interface SearchBarProps extends Omit<InputProps, "startElement" | "endElement"> {
  placeholder?: string;
}

/** Search field with an accessible clear action and a 48dp touch target. */
export function SearchBar({ value, onChangeText, placeholder = "Search", ...rest }: SearchBarProps) {
  const palette = useResolvedPalette();
  return (
    <Input
      {...rest}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoCorrect={false}
      autoCapitalize="none"
      returnKeyType="search"
      startElement={<MaterialCommunityIcons name="magnify" size={20} color={palette.mutedForeground} />}
      endElement={
        value ? (
          <PressableScale
            onPress={() => onChangeText?.("")}
            haptic="selection"
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            className="min-h-12 min-w-12 items-center justify-center rounded-sm hover:bg-muted focus:border-ring"
          >
            <MaterialCommunityIcons name="close" size={18} color={palette.mutedForeground} />
          </PressableScale>
        ) : undefined
      }
    />
  );
}

export function SearchHint({ children }: { children: string }) {
  return <Text className="text-caption text-muted-foreground">{children}</Text>;
}
