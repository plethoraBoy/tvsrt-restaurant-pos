import { BottomSheetTextInput, BottomSheetView } from "@gorhom/bottom-sheet";
import { FlashList } from "@shopify/flash-list";
import { cssInterop, remapProps } from "nativewind";

/**
 * NativeWind 4 maps `className` to `style` via the JSX transform for core
 * components. Third-party components and lists with several style props need
 * an explicit remap/interop so their `.*ClassName` props compile to styles.
 */
export const StyledFlashList = remapProps(FlashList, {
  className: "style",
  ListEmptyComponentClassName: "ListEmptyComponentStyle",
  ListHeaderComponentClassName: "ListHeaderComponentStyle",
  ListFooterComponentClassName: "ListFooterComponentStyle",
});

/** Bottom-sheet children keep their gesture wiring while accepting Tailwind. */
export const StyledSheetView = cssInterop(BottomSheetView, {
  className: { target: "style" },
});

export const StyledSheetTextInput = cssInterop(BottomSheetTextInput, {
  className: { target: "style" },
  placeholderClassName: {
    target: false,
    nativeStyleToProp: { color: "placeholderTextColor" },
  },
});
