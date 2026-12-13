import asyncio
from typing import Literal
from fastapi import FastAPI, Response

app = FastAPI()


@app.get("/health/{scenario}")
async def health(scenario: Literal["ok", "down", "unknown", "bad", "error", "slow"]):
    if scenario == "slow":
        await asyncio.sleep(7)
        return {"status": "ok"}
    if scenario == "error":
        return Response(status_code=503)
    if scenario == "bad":
        return Response("invalid", media_type="application/json")
    return {"status": scenario}
