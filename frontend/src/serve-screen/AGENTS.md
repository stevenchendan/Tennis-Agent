# Serve screen review

For changes to the player, animation, coaching cues, camera or overlays, ask the independent `serve_model_reviewer` agent to review both visual realism and biomechanics. Give it freshly rendered poses and the motion check results. Follow [the review loop](../../../docs/serve-screen.md). When it finds an issue, fix it, render the same views again and have the reviewer compare them. Keep unresolved issues explicit in the delivery notes.
