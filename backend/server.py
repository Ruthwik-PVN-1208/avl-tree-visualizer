from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# AVL Tree Node
class AVLNode:
    def __init__(self, value: str):
        self.value = value
        self.left: Optional[AVLNode] = None
        self.right: Optional[AVLNode] = None
        self.height = 1
        self.balance_factor = 0

    def to_dict(self) -> Dict[str, Any]:
        """Convert node to dictionary for JSON serialization"""
        return {
            "value": self.value,
            "left": self.left.to_dict() if self.left else None,
            "right": self.right.to_dict() if self.right else None,
            "height": self.height,
            "balance_factor": self.balance_factor
        }


class AVLTree:
    def __init__(self):
        self.root: Optional[AVLNode] = None
        self.history: List[Optional[AVLNode]] = []
        self.rotation_steps: List[Dict[str, Any]] = []

    def get_height(self, node: Optional[AVLNode]) -> int:
        if not node:
            return 0
        return node.height

    def get_balance(self, node: Optional[AVLNode]) -> int:
        if not node:
            return 0
        return self.get_height(node.left) - self.get_height(node.right)

    def update_height(self, node: AVLNode):
        node.height = 1 + max(self.get_height(node.left), self.get_height(node.right))
        node.balance_factor = self.get_balance(node)

    def right_rotate(self, z: AVLNode) -> AVLNode:
        y = z.left
        T3 = y.right

        # Record rotation step
        self.rotation_steps.append({
            "type": "right_rotation",
            "pivot": z.value,
            "new_root": y.value,
            "description": f"Right rotation at {z.value}"
        })

        # Perform rotation
        y.right = z
        z.left = T3

        # Update heights
        self.update_height(z)
        self.update_height(y)

        return y

    def left_rotate(self, z: AVLNode) -> AVLNode:
        y = z.right
        T2 = y.left

        # Record rotation step
        self.rotation_steps.append({
            "type": "left_rotation",
            "pivot": z.value,
            "new_root": y.value,
            "description": f"Left rotation at {z.value}"
        })

        # Perform rotation
        y.left = z
        z.right = T2

        # Update heights
        self.update_height(z)
        self.update_height(y)

        return y

    def insert(self, node: Optional[AVLNode], value: str) -> AVLNode:
        # Standard BST insertion
        if not node:
            return AVLNode(value)

        if value < node.value:
            node.left = self.insert(node.left, value)
        elif value > node.value:
            node.right = self.insert(node.right, value)
        else:
            # Duplicate values not allowed
            return node

        # Update height and balance factor
        self.update_height(node)
        balance = self.get_balance(node)

        # Left Left Case
        if balance > 1 and value < node.left.value:
            self.rotation_steps.append({
                "type": "LL",
                "at_node": node.value,
                "description": f"Left-Left case at {node.value}"
            })
            return self.right_rotate(node)

        # Right Right Case
        if balance < -1 and value > node.right.value:
            self.rotation_steps.append({
                "type": "RR",
                "at_node": node.value,
                "description": f"Right-Right case at {node.value}"
            })
            return self.left_rotate(node)

        # Left Right Case
        if balance > 1 and value > node.left.value:
            self.rotation_steps.append({
                "type": "LR",
                "at_node": node.value,
                "description": f"Left-Right case at {node.value}"
            })
            node.left = self.left_rotate(node.left)
            return self.right_rotate(node)

        # Right Left Case
        if balance < -1 and value < node.right.value:
            self.rotation_steps.append({
                "type": "RL",
                "at_node": node.value,
                "description": f"Right-Left case at {node.value}"
            })
            node.right = self.right_rotate(node.right)
            return self.left_rotate(node)

        return node

    def insert_value(self, value: str):
        """Insert a value and save history"""
        self.rotation_steps = []
        self.history.append(self.copy_tree(self.root))
        self.root = self.insert(self.root, value)
        return self.rotation_steps

    def undo(self) -> bool:
        """Undo last insertion"""
        if self.history:
            self.root = self.history.pop()
            return True
        return False

    def clear(self):
        """Clear the tree"""
        self.root = None
        self.history = []

    def copy_tree(self, node: Optional[AVLNode]) -> Optional[AVLNode]:
        """Deep copy of tree for history"""
        if not node:
            return None
        new_node = AVLNode(node.value)
        new_node.height = node.height
        new_node.balance_factor = node.balance_factor
        new_node.left = self.copy_tree(node.left)
        new_node.right = self.copy_tree(node.right)
        return new_node

    def to_dict(self) -> Optional[Dict[str, Any]]:
        """Convert tree to dictionary"""
        if not self.root:
            return None
        return self.root.to_dict()


# Global AVL tree instance
avl_tree = AVLTree()


# Pydantic models
class InsertRequest(BaseModel):
    value: str

class InsertResponse(BaseModel):
    success: bool
    message: str
    tree: Optional[Dict[str, Any]]
    rotation_steps: List[Dict[str, Any]]

class TreeResponse(BaseModel):
    tree: Optional[Dict[str, Any]]

class UndoResponse(BaseModel):
    success: bool
    message: str
    tree: Optional[Dict[str, Any]]

class ClearResponse(BaseModel):
    success: bool
    message: str


# AVL Tree endpoints
@api_router.post("/avl/insert", response_model=InsertResponse)
async def insert_node(request: InsertRequest):
    try:
        if not request.value or not request.value.strip():
            raise HTTPException(status_code=400, detail="Value cannot be empty")
        
        rotation_steps = avl_tree.insert_value(request.value.strip())
        tree_dict = avl_tree.to_dict()
        
        return InsertResponse(
            success=True,
            message=f"Node '{request.value}' inserted successfully",
            tree=tree_dict,
            rotation_steps=rotation_steps
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/avl/undo", response_model=UndoResponse)
async def undo_operation():
    try:
        success = avl_tree.undo()
        tree_dict = avl_tree.to_dict()
        
        if success:
            return UndoResponse(
                success=True,
                message="Last operation undone successfully",
                tree=tree_dict
            )
        else:
            return UndoResponse(
                success=False,
                message="Nothing to undo",
                tree=tree_dict
            )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/avl/clear", response_model=ClearResponse)
async def clear_tree():
    try:
        avl_tree.clear()
        return ClearResponse(
            success=True,
            message="Tree cleared successfully"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/avl/tree", response_model=TreeResponse)
async def get_tree():
    try:
        tree_dict = avl_tree.to_dict()
        return TreeResponse(tree=tree_dict)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Default routes
@api_router.get("/")
async def root():
    return {"message": "AVL Tree Visualization API"}


# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
