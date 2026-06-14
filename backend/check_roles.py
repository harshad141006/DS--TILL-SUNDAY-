import asyncio
from motor.motor_asyncio import AsyncIOMotorClient

async def check():
    client = AsyncIOMotorClient('mongodb://localhost:27017')
    db = client['smart_attendance_db']
    users = await db['users'].find({}, {'email': 1, 'role': 1}).to_list(20)
    for u in users:
        print('Email:', u.get('email'), '| Role:', repr(u.get('role')))
    client.close()

asyncio.run(check())
