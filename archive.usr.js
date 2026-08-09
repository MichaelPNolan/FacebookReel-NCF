  const UI_STYLES = `
    .fr-ncf-hud {
        position: fixed; background-color: rgba(15, 15, 15, 0.95);
        color: #00ff41; padding: 10px 15px; border-radius: 6px;
        font-size: 11px; font-family: monospace; border: 1px solid #00ff41;
        box-shadow: 0 0 15px rgba(0, 255, 65, 0.3); overflow-y: auto;
        z-index: 2147483647; pointer-events: auto;
    }
    #fr-ncf-overlay { bottom: 100px; left: 20px; opacity: 0.6; max-height: calc(100vh - 150px); }
    #fr-ncf-overlay.minimized { bottom: 20px; width: 180px; max-height: none; overflow-y: hidden; }

    #fr-secondary-hud {
        position: fixed; bottom: 100px; width: 200px; z-index: 2147483646;
        background-color: rgba(15, 15, 15, 0.95); color: #00ff41; padding: 10px;
        border-radius: 6px; font-size: 11px; font-family: monospace;
        border: 1px solid #2196F3; box-shadow: 0 0 15px rgba(33, 150, 243, 0.3);
        max-height: calc(100vh - 150px); overflow-y: auto;
    }

    #fr-console-hud {
        position: fixed; top: 3vh; bottom: 3vh; width: 400px; z-index: 2147483645;
        background-color: rgba(10, 10, 10, 0.97); color: #00ff41; padding: 10px;
        border-radius: 6px; font-size: 10px; font-family: monospace; border: 1px solid #00ff41;
        box-shadow: 0 0 20px rgba(0, 255, 65, 0.3); display: flex; flex-direction: column;
        overflow: hidden; word-wrap: break-word; white-space: pre-wrap; opacity: 0.97;
    }

    .fr-btn-main { background: #222; color: #0f4; border: 1px solid #0f4; cursor: pointer; margin: 2px; padding: 2px 5px; font-size: 10px; }
    .fr-btn-mini { background: #111; color: #0f4; border: 1px solid #444; cursor: pointer; padding: 0 4px; font-size: 10px; line-height: 1.2; height: 18px; }

    .fr-genre-tag, .fr-genre-toggle { cursor: pointer; border: 2px solid; font-weight: bold; background: #111; color: #00ff41; margin: 2px; padding: 2px 4px; font-size: 9px; }
    .fr-genre-dense .fr-genre-tag, .fr-genre-dense .fr-genre-toggle { margin: 0; padding: 1px 4px; font-size: 14px; }

    .fr-genre-tag.managing { color: #ffff00; border-color: #ffff00; box-shadow: 0 0 10px rgba(255, 255, 0, 0.4); }
    .fr-genre-tag.match { color: #2196F3; border-color: #2196F3; }
    .fr-genre-tag.blocked { color: #ff4141; border-color: #ff4141; }
    .fr-genre-tag.match.blocked { color: #ff4141; border-color: #2196F3; box-shadow: 0 0 15px rgba(33, 150, 243, 0.8); }
    .fr-genre-toggle.blocked { background: #411; }

    .fr-ncf-placeholder {
        position: absolute; top: 0; left: 0; width: 100%; height: 100%;
        background-color: #0a0a0a; color: #e4e6eb; display: flex; flex-direction: column;
        justify-content: center; align-items: center; z-index: 100;
        font-family: Segoe UI, Helvetica, Arial, sans-serif; text-align: center;
        padding: 30px; box-sizing: border-box; border: 1px solid #333;
    }
    .fr-ncf-placeholder .shield { font-size: 64px; margin-bottom: 20px; filter: drop-shadow(0 0 10px rgba(255,65,65,0.3)); }
    .fr-ncf-placeholder .title { font-size: 24px; font-weight: 800; color: #ff4141; margin-bottom: 15px; letter-spacing: 0.5px; }
    .fr-ncf-placeholder .meta-row { font-size: 14px; color: #b0b3b8; margin-bottom: 8px; }
    .fr-ncf-placeholder .meta-row strong { color: #e4e6eb; }
    .fr-ncf-placeholder .desc-box { font-size: 13px; line-height: 1.5; color: #8a8d91; max-width: 320px; background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px; }
    .fr-ncf-placeholder .footer-note { margin-top: 15px; font-size: 11px; color: #8a8d91; }

    .fr-ncf-unblock-temp { background: #1877f2; border: none; color: white; padding: 8px 20px; border-radius: 6px; cursor: pointer; font-weight: bold; margin: 5px; }
    .fr-ncf-untag-genre { background: #444; border: 1px solid #666; color: #eee; padding: 8px 20px; border-radius: 6px; cursor: pointer; font-weight: bold; margin: 5px; white-space: nowrap; }
    .fr-ncf-scrollback-indicator { position: absolute; top: 10px; right: 10px; background: #ff7a00; color: #fff; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; }

    @keyframes fr-ncf-flash-red-blue {
        0%, 33%, 66%, 100% { color: #2196F3; border-color: #2196F3; box-shadow: 0 0 20px rgba(33, 150, 243, 0.9); }
        16%, 50%, 83% { color: #ff4141; border-color: #ff4141; box-shadow: 0 0 20px rgba(255, 65, 65, 0.9); }
    }
    .fr-ncf-flash-blocked { animation: fr-ncf-flash-red-blue 1.5s ease-in-out forwards !important; }

    #fr-ctx-menu {
        position: fixed; background-color: #111; border: 1px solid #00ff41;
        z-index: 2147483647; display: flex; flex-direction: column;
        padding: 2px; box-shadow: 5px 5px 15px rgba(0,0,0,0.5);
    }
    .fr-ctx-item {
        background: none; border: none; color: #00ff41; textAlign: left;
        padding: 6px 12px; cursor: pointer; fontSize: 11px; fontFamily: monospace;
    }
    .fr-ctx-item:hover { background: #222; }

    #fr-console-scroll {
        font-size: 9px; flex: 1; overflow-y: auto; scroll-behavior: auto;
        border: 1px solid #002200; background: rgba(0,5,0,0.5);
    }
    .fr-log-text-entry { margin: 3px 0; padding: 3px; background: #002200; border-left: 2px solid #00cc00; padding-left: 4px; }
    .fr-log-id-entry { margin: 2px 0; border-bottom: 1px solid #003300; padding-bottom: 2px; color: #ff00ff; }
    .fr-log-debug-entry { margin: 2px 0; border-bottom: 1px solid #003300; padding-bottom: 2px; }

    .fr-stats-container { cursor: context-menu; border-bottom: 1px solid #222; margin-bottom: 4px; padding-bottom: 2px; }
    .fr-log-container { margin-top: 8px; border-top: 1px solid #333; padding-top: 5px; height: 85px; overflow: hidden; box-sizing: border-box; }
    .fr-log-entry { font-size: 9px; color: #ffff00; height: 12px; line-height: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .fr-secondary-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid #2196F3; padding-bottom: 4px; }
    .fr-secondary-header.meta { border-bottom-color: #ffff00; }
    .fr-secondary-item { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; border-bottom: 1px solid #222; padding: 2px 0; }
    .fr-secondary-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }

    .fr-console-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 2px solid #00ff41; padding-bottom: 4px; }
    .fr-console-summary { color: #00ff41; margin-bottom: 8px; padding: 4px; background: #001a00; border-left: 2px solid #00ff41; font-size: 9px; }
    .fr-console-summary.paused { color: #ff9800; border-left-color: #ff9800; }

    .fr-meta-section { margin-top: 8px; border-top: 1px solid #333; padding-top: 5px; display: flex; align-items: center; gap: 8px; }
    .fr-meta-display { color: #fff; font-size: 9px; font-style: italic; line-height: 1.2; white-space: pre-wrap; max-width: min(25vw, 350px); overflow-wrap: break-word; margin-top: 2px; }
    
    .fr-option-row { display: flex; align-items: center; margin-bottom: 5px; cursor: pointer; }
    .fr-option-row input { pointer-events: none; margin-right: 8px; }

    .fr-placeholder-overlay {
        font-family: Segoe UI, Helvetica, Arial, sans-serif;
        text-align: center;
        color: #e4e6eb;
        display: flex;
        flex-direction: column;
        align-items: center;
    }
  `;



   /**
   * Flashes a blocked placeholder to draw user attention when they scroll back to a blocked reel.
   * Creates a visual pulse effect on the shield icon and blocked message.
   * Delays scroll resume to give user time to read the message.
   */
  const flashBlockedPlaceholder = (placeholder) => {
    if (!placeholder) return;
    
    const shieldIcon = placeholder.querySelector('div[style*="font-size: 64px"]');
    const blockedText = placeholder.querySelector('div:nth-child(2)');
    
    if (!shieldIcon || !blockedText) return;
    
    const originalShieldFilter = shieldIcon.style.filter;
    const originalBlockedColor = blockedText.style.color;
    
    let flashCount = 0;
    const flashInterval = setInterval(() => {
      if (flashCount >= 4) {
        clearInterval(flashInterval);
        shieldIcon.style.filter = originalShieldFilter;
        blockedText.style.color = originalBlockedColor;
        return;
      }
      
      if (flashCount % 2 === 0) {
        // Flash on
        shieldIcon.style.filter = 'drop-shadow(0 0 20px rgba(255, 65, 65, 0.8))';
        blockedText.style.color = '#ff6565';
      } else {
        // Flash off
        shieldIcon.style.filter = originalShieldFilter;
        blockedText.style.color = originalBlockedColor;
      }
      
      flashCount++;
    }, 250);
  }; 