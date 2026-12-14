// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "TikTokUnsaver",
    platforms: [
        .iOS(.v17),
    ],
    products: [
        // xtool baut die App aus dem einen Library-Produkt
        .library(name: "TikTokUnsaver", targets: ["TikTokUnsaver"]),
    ],
    targets: [
        .target(name: "TikTokUnsaver"),
    ]
)
