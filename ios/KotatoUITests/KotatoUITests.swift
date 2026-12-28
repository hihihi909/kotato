import XCTest

final class KotatoUITests: XCTestCase {
    @MainActor
    func testOfflineBattle() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US", "-KotatoOffline"]
        app.launch()

        // A fresh simulator has no cached gameplay files or account.
        let game = app.webViews.firstMatch
        XCTAssertTrue(game.waitForExistence(timeout: 20), "Missing game view")
        let guest = button("Play as guest", in: game)
        // The simulator can expose an empty WKWebView before its web process
        // has finished a cold launch. Keep a diagnostic from this fresh,
        // offline simulator when that process never displays the menu.
        guard guest.waitForExistence(timeout: 65) else {
            capture("00-launch")
            let ready = app.staticTexts["Kotato crypto ready"].exists
            let controls = game.buttons.allElementsBoundByIndex.map { $0.label }
            XCTFail("No guest menu after cold launch. WebKit ready: \(ready), buttons: \(controls)")
            return
        }
        XCTAssertTrue(app.staticTexts["Kotato crypto ready"].waitForExistence(timeout: 20),
                      "The packaged game has no Web Crypto support")
        // The accessibility tree may arrive before WebKit paints the first frame.
        XCTAssertTrue(guest.wait(for: \.isHittable, toEqual: true, timeout: 20))
        capture("01-welcome")
        guest.tap()
        let cup = button("Weekly Cup", in: game)
        XCTAssertTrue(cup.waitForExistence(timeout: 25), "No guest home menu")
        capture("02-home")

        // Capture the roster in addition to the gameplay screens.
        button("Play single player", in: game).tap()
        XCTAssertTrue(button("Quarryhand", in: game).waitForExistence(timeout: 10))
        capture("03-roster")
        button("Back", in: game).tap()
        XCTAssertTrue(cup.waitForExistence(timeout: 10))

        cup.tap()
        let unranked = button("Play unranked", in: game)
        XCTAssertTrue(unranked.waitForExistence(timeout: 10), "Unranked play must work offline")
        unranked.tap()
        let stats = button("Stats", in: game)
        XCTAssertTrue(stats.waitForExistence(timeout: 10), "Missing battle controls")

        // The first wave starts at 22 seconds. Wait for live combat and actual
        // simulation progress instead of capturing an empty opening frame.
        let running = game.staticTexts.matching(
            NSPredicate(format: "label MATCHES %@", ".*00:1[0-8].*")
        ).firstMatch
        XCTAssertTrue(running.waitForExistence(timeout: 18), "The wave timer did not advance")
        capture("04-battle")
        stats.tap()
        let accuracy = game.descendants(matching: .any).matching(
            NSPredicate(format: "label CONTAINS[c] %@", "Accuracy")
        ).firstMatch
        XCTAssertTrue(accuracy.waitForExistence(timeout: 5), "Live weapon charts did not open")
        capture("05-stats")
    }

    @MainActor
    private func button(_ label: String, in game: XCUIElement) -> XCUIElement {
        game.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", label)).firstMatch
    }

    @MainActor
    private func capture(_ name: String) {
        let image = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(
            uniformTypeIdentifier: "public.png",
            name: "Kotato-\(name).png",
            payload: image.pngRepresentation,
            userInfo: nil
        )
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
