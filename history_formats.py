"""Read the versioned MeshChatX message bundle without running upstream code."""

import json

import RNS

MESHCHATX_FORMAT = "meshchatx/messages/v2"


def convert_meshchatx(archive, owner, max_messages):
    """Map sender/recipient-addressed history to ciXnet's validated archive schema."""
    local = RNS.Destination.hash_from_name_and_identity(
        "lxmf.delivery", bytes.fromhex(owner)
    ).hex()
    rows = archive.get("messages")
    if not isinstance(rows, list) or not rows or len(rows) > max_messages:
        raise ValueError("Choose a MeshChatX export containing 1–10,000 messages")
    messages = []
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Invalid MeshChatX message")
        source, destination = row.get("source_hash"), row.get("destination_hash")
        if source == local:
            direction, peer = "out", destination
        elif destination == local:
            direction, peer = "in", source
        else:
            raise ValueError(
                "This MeshChatX history does not belong to the selected identity"
            )
        files = _attachments(row)
        messages.append(
            dict(
                id=row.get("hash"),
                peer=peer,
                direction=direction,
                content=row.get("content"),
                timestamp=row.get("timestamp"),
                attachments=files,
                metadata={"source_format": MESHCHATX_FORMAT, "record": row},
            )
        )
    return dict(
        format="cixnet-history",
        version=1,
        owner=owner,
        messages=messages,
        names=_contact_names(archive, max_messages),
        blocked=[],
    )


def _attachments(row):
    fields = row.get("fields") or {}
    if isinstance(fields, str):
        fields = json.loads(fields)
    if not isinstance(fields, dict):
        raise ValueError("Invalid MeshChatX message fields")
    files = []
    attachments = fields.get("file_attachments", [])
    if not isinstance(attachments, list):
        raise ValueError("Invalid MeshChatX file attachments")
    for item in attachments:
        if not isinstance(item, dict):
            raise ValueError("Invalid MeshChatX attachment")
        files.append(
            dict(name=item.get("file_name"), data=item.get("file_bytes"), image=False)
        )
    image = fields.get("image")
    if image is not None:
        if not isinstance(image, dict):
            raise ValueError("Invalid MeshChatX image")
        # Keep the bytes independent of a type supplied by the archive.
        extension = image.get("image_type")
        if extension not in ("png", "jpg", "jpeg", "webp", "gif"):
            extension = "bin"
        files.append(
            dict(name=f"image.{extension}", data=image.get("image_bytes"), image=True)
        )
    audio = fields.get("audio")
    if audio is not None:
        if not isinstance(audio, dict):
            raise ValueError("Invalid MeshChatX audio")
        files.append(
            dict(
                name="voice.opus" if audio.get("audio_mode") == 16 else "voice.audio",
                data=audio.get("audio_bytes"),
                image=False,
                audio=audio.get("audio_mode"),
            )
        )
    return files


def _contact_names(archive, max_messages):
    names = {}
    display_names = archive.get("display_names", [])
    contacts = archive.get("contacts", [])
    if not isinstance(display_names, list) or not isinstance(contacts, list):
        raise ValueError("Invalid MeshChatX contact metadata")
    if len(display_names) + len(contacts) > max_messages:
        raise ValueError("Too many MeshChatX contacts")
    for item in contacts:
        if not isinstance(item, dict):
            raise ValueError("Invalid MeshChatX contact")
        if item.get("lxmf_address") and item.get("name"):
            if not isinstance(item["lxmf_address"], str):
                raise ValueError("Invalid MeshChatX contact address")
            names[item["lxmf_address"]] = item["name"]
    for item in display_names:
        if not isinstance(item, dict) or not isinstance(
            item.get("destination_hash"), str
        ):
            raise ValueError("Invalid MeshChatX display name")
        names[item.get("destination_hash")] = item.get("display_name")
    return names
