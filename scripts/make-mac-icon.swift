import AppKit
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let arguments = CommandLine.arguments
guard arguments.count == 3,
      let picture = CGImageSourceCreateWithURL(URL(fileURLWithPath: arguments[1]) as CFURL, nil),
      let original = CGImageSourceCreateImageAtIndex(picture, 0, nil),
      let robin = original.cropping(to: CGRect(x: 39, y: 668, width: 455, height: 324))
else { fatalError("Pass the approved European Robin plate and an iconset directory.") }

let output = URL(fileURLWithPath: arguments[2], isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
let colors = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ rgb: UInt32, _ opacity: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
            blue: CGFloat(rgb & 255) / 255, alpha: opacity)
}

let sizes = [("icon_16x16", 16), ("icon_16x16@2x", 32), ("icon_32x32", 32), ("icon_32x32@2x", 64),
             ("icon_128x128", 128), ("icon_128x128@2x", 256), ("icon_256x256", 256),
             ("icon_256x256@2x", 512), ("icon_512x512", 512), ("icon_512x512@2x", 1024)]
for (name, size) in sizes {
    let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                            space: colors, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let unit = CGFloat(size) / 1024
    context.scaleBy(x: unit, y: unit)
    let plate = CGPath(roundedRect: CGRect(x: 75, y: 75, width: 874, height: 874),
                       cornerWidth: 193, cornerHeight: 193, transform: nil)
    context.setShadow(offset: CGSize(width: 0, height: -13), blur: 32, color: color(0x342820, 0.38))
    context.setFillColor(color(0xF4E9CF))
    context.addPath(plate)
    context.fillPath()
    context.setShadow(offset: .zero, blur: 0, color: nil)
    context.addPath(plate)
    context.clip()
    let paper = CGGradient(colorsSpace: colors, colors: [color(0xFDF4DF), color(0xE8D7B3)] as CFArray,
                           locations: [0, 1])!
    context.drawLinearGradient(paper, start: CGPoint(x: 250, y: 900), end: CGPoint(x: 740, y: 70),
                               options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])

    context.setStrokeColor(color(0x7D6247, 0.39))
    context.setLineWidth(size < 64 ? 9 : 4)
    context.addPath(CGPath(roundedRect: CGRect(x: 115, y: 115, width: 794, height: 794),
                           cornerWidth: 153, cornerHeight: 153, transform: nil))
    context.strokePath()

    context.saveGState()
    let mount = CGRect(x: 135, y: 239, width: 754, height: 548)
    context.addPath(CGPath(roundedRect: mount, cornerWidth: 111, cornerHeight: 111, transform: nil))
    context.clip()
    context.interpolationQuality = .high
    context.setBlendMode(.multiply)
    context.draw(robin, in: mount)
    context.restoreGState()

    let png = output.appendingPathComponent(name).appendingPathExtension("png")
    let writer = CGImageDestinationCreateWithURL(png as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(writer, context.makeImage()!, nil)
    guard CGImageDestinationFinalize(writer) else { fatalError("Could not write \(png)") }
}
