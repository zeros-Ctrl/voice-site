from fastapi import APIRouter, Depends

from src.auth import require_admin
from src.schemas import TagCreateRequest, TagUpdateRequest
from src.services import tags_service

router = APIRouter()


@router.get("/api/tags")
def list_tags(voice: str = "", category: str = "", q: str = ""):
    return tags_service.list_tags(voice=voice, category=category, q=q)


@router.get("/api/tags/{tag_id}")
def get_tag(tag_id: int):
    return tags_service.get_tag(tag_id)


@router.post("/api/tags", dependencies=[Depends(require_admin)])
def create_tag(body: TagCreateRequest):
    return tags_service.create_tag(body)


@router.put("/api/tags/{tag_id}", dependencies=[Depends(require_admin)])
def update_tag(tag_id: int, body: TagUpdateRequest):
    return tags_service.update_tag(tag_id, body)


@router.post("/api/tags/{tag_id}/resynthesize", dependencies=[Depends(require_admin)])
def resynthesize_tag(tag_id: int):
    return tags_service.resynthesize_tag(tag_id)


@router.delete("/api/tags/{tag_id}", dependencies=[Depends(require_admin)])
def delete_tag(tag_id: int):
    return tags_service.delete_tag(tag_id)


__all__ = ["router"]
