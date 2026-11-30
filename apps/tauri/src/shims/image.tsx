import React from "react";

interface ImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string | { src: string };
  fill?: boolean;
  unoptimized?: boolean;
}

export default function Image({ src, fill, unoptimized: _unoptimized, style, ...rest }: ImageProps) {
  const source = typeof src === "string" ? src : src.src;
  return (
    <img
      src={source}
      style={fill ? { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style } : style}
      {...rest}
    />
  );
}
