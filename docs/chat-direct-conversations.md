# Direct conversations

Direct chats use a canonical key for the two user IDs. Creating the same chat
from either side returns the same conversation. Conversation and membership
creation commit together. Direct chats cannot add members.

Leaving or removing a member releases the key in the same transaction as
membership removal. A subsequent chat starts a new conversation and does not
restore access to the old history. Existing duplicate conversations are preserved.
The migration selects the oldest eligible conversation as the canonical one.

Apply migration `20261227220000-ChatDirectPairs` before deploying the backend.
Run `node test/chat-message-requests.integration.cjs` after building. The
PostgreSQL mode also exercises concurrent creation, reactions and pins.
