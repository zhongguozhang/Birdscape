import CoreGraphics
import Foundation
import ImageIO

// Draw the songbird in an 18-unit canvas. The eye and wing are transparent so
// macOS can recolor the silhouette in either appearance.
let bird = CGMutablePath()
func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }
func curve(_ x1: CGFloat, _ y1: CGFloat, _ x2: CGFloat, _ y2: CGFloat, _ x: CGFloat, _ y: CGFloat) {
    bird.addCurve(to: point(x, y), control1: point(x1, y1), control2: point(x2, y2))
}

bird.move(to: point(1.1, 10.7))
curve(2.9, 10.9, 4.4, 10.8, 5.3, 10.3)
curve(6.5, 9.7, 6.9, 8.2, 8.0, 7.3)
curve(8.7, 6.7, 9.5, 6.3, 10.4, 6.0)
curve(10.7, 4.4, 11.8, 3.4, 13.2, 3.4)
curve(14.4, 3.4, 15.2, 4.0, 15.6, 4.9)
bird.addLine(to: point(17.0, 5.45))
bird.addLine(to: point(15.6, 6.1))
curve(15.7, 8.8, 14.6, 11.2, 12.7, 12.7)
curve(10.8, 14.2, 8.4, 14.6, 6.1, 13.8)
curve(5.2, 13.5, 4.7, 13.2, 4.1, 12.8)
bird.addLine(to: point(2.2, 12.6))
bird.closeSubpath()

bird.addEllipse(in: CGRect(x: 13.05, y: 4.6, width: 1.2, height: 1.2))
bird.move(to: point(5.9, 11.5))
curve(7.7, 11.9, 9.3, 11.2, 11.25, 9.6)
curve(10.65, 11.45, 9.5, 12.45, 8.0, 12.65)
curve(7.1, 12.75, 6.4, 12.2, 5.9, 11.5)
bird.closeSubpath()

let output = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "desktop", isDirectory: true)
for scale in [1, 2] {
    let pixels = 16 * scale
    let context = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    context.translateBy(x: 0, y: CGFloat(pixels))
    let units = CGFloat(pixels) / 18
    context.scaleBy(x: units, y: -units)
    context.setFillColor(red: 0, green: 0, blue: 0, alpha: 1)
    context.addPath(bird)
    context.fillPath(using: .evenOdd)

    let name = scale == 1 ? "trayTemplate.png" : "trayTemplate@2x.png"
    let destination = CGImageDestinationCreateWithURL(output.appendingPathComponent(name) as CFURL, "public.png" as CFString, 1, nil)!
    let properties = [kCGImagePropertyDPIWidth: 72 * scale, kCGImagePropertyDPIHeight: 72 * scale]
    CGImageDestinationAddImage(destination, context.makeImage()!, properties as CFDictionary)
    precondition(CGImageDestinationFinalize(destination), "Could not write \(name)")
}
