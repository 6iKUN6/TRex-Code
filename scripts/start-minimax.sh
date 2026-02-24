#!/bin/bash
# Quick start script for MiniMax development testing

# Load .env file
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
else
    echo "❌ Error: .env file not found"
    exit 1
fi

# Check if API key is set
if [ -z "$ANTHROPIC_API_KEY" ]; then
    echo "❌ Error: ANTHROPIC_API_KEY not found in .env"
    exit 1
fi

# Show config
echo "🚀 Starting dev-agent with MiniMax..."
echo ""
echo "   Provider: Anthropic (MiniMax compatible)"
echo "   Base URL: https://api.minimaxi.com/anthropic"
echo "   Model: MiniMax-M2"
echo ""
echo "   Type /model to switch models"
echo "   Type /exit to quit"
echo ""
echo "─────────────────────────────────────────"
echo ""

# Start dev-agent with MiniMax configuration
exec node dist/cli.js \
    -p anthropic \
    -u https://api.minimaxi.com/anthropic \
    -m MiniMax-M2
