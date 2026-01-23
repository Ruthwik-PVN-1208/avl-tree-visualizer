import { useState, useEffect, useRef } from "react";
import "@/App.css";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [nodeValue, setNodeValue] = useState("");
  const [tree, setTree] = useState(null);
  const [animatingSteps, setAnimatingSteps] = useState([]);
  const [currentStep, setCurrentStep] = useState(-1);
  const [isAnimating, setIsAnimating] = useState(false);
  const svgRef = useRef(null);

  const NODE_RADIUS = 30;
  const LEVEL_HEIGHT = 120;
  const MIN_HORIZONTAL_SPACING = 80;

  // Calculate positions for tree nodes
  const calculatePositions = (node, x, y, level, horizontalSpacing) => {
    if (!node) return [];

    const positions = [
      {
        value: node.value,
        x,
        y,
        balanceFactor: node.balance_factor,
        height: node.height
      }
    ];

    const nextSpacing = horizontalSpacing / 2;

    if (node.left) {
      positions.push(
        ...calculatePositions(
          node.left,
          x - horizontalSpacing,
          y + LEVEL_HEIGHT,
          level + 1,
          nextSpacing
        )
      );
    }

    if (node.right) {
      positions.push(
        ...calculatePositions(
          node.right,
          x + horizontalSpacing,
          y + LEVEL_HEIGHT,
          level + 1,
          nextSpacing
        )
      );
    }

    return positions;
  };

  // Calculate edges between nodes
  const calculateEdges = (node, parentX, parentY, x, y, level, horizontalSpacing) => {
    if (!node) return [];

    const edges = [];
    const nextSpacing = horizontalSpacing / 2;

    if (node.left) {
      const leftX = x - horizontalSpacing;
      const leftY = y + LEVEL_HEIGHT;
      edges.push({
        x1: x,
        y1: y,
        x2: leftX,
        y2: leftY
      });
      edges.push(
        ...calculateEdges(node.left, x, y, leftX, leftY, level + 1, nextSpacing)
      );
    }

    if (node.right) {
      const rightX = x + horizontalSpacing;
      const rightY = y + LEVEL_HEIGHT;
      edges.push({
        x1: x,
        y1: y,
        x2: rightX,
        y2: rightY
      });
      edges.push(
        ...calculateEdges(node.right, x, y, rightX, rightY, level + 1, nextSpacing)
      );
    }

    return edges;
  };

  const getTreeHeight = (node) => {
    if (!node) return 0;
    return node.height;
  };

  const handleInsert = async () => {
    if (!nodeValue.trim()) {
      toast.error("Please enter a value");
      return;
    }

    try {
      const response = await axios.post(`${API}/avl/insert`, {
        value: nodeValue.trim()
      });

      if (response.data.success) {
        setTree(response.data.tree);
        
        // Animate rotation steps
        if (response.data.rotation_steps && response.data.rotation_steps.length > 0) {
          setAnimatingSteps(response.data.rotation_steps);
          setIsAnimating(true);
          setCurrentStep(0);
          
          // Show rotation messages
          response.data.rotation_steps.forEach((step, index) => {
            setTimeout(() => {
              toast.info(step.description);
            }, index * 1000);
          });

          // End animation
          setTimeout(() => {
            setIsAnimating(false);
            setCurrentStep(-1);
            setAnimatingSteps([]);
          }, response.data.rotation_steps.length * 1000 + 500);
        }

        toast.success(response.data.message);
        setNodeValue("");
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to insert node");
    }
  };

  const handleUndo = async () => {
    try {
      const response = await axios.post(`${API}/avl/undo`);
      
      if (response.data.success) {
        setTree(response.data.tree);
        toast.success(response.data.message);
      } else {
        toast.info(response.data.message);
      }
    } catch (error) {
      toast.error("Failed to undo operation");
    }
  };

  const handleClear = async () => {
    try {
      const response = await axios.post(`${API}/avl/clear`);
      
      if (response.data.success) {
        setTree(null);
        toast.success(response.data.message);
      }
    } catch (error) {
      toast.error("Failed to clear tree");
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      handleInsert();
    }
  };

  // Render tree visualization
  const renderTree = () => {
    if (!tree) {
      return (
        <div className="empty-state" data-testid="empty-tree-state">
          <div className="empty-icon">🌳</div>
          <h3>No Tree Yet</h3>
          <p>Start by inserting a node to build your AVL tree</p>
        </div>
      );
    }

    const treeHeight = getTreeHeight(tree);
    const initialSpacing = Math.max(MIN_HORIZONTAL_SPACING * Math.pow(2, treeHeight - 2), MIN_HORIZONTAL_SPACING);
    const svgWidth = Math.max(800, initialSpacing * 3);
    const svgHeight = Math.max(400, treeHeight * LEVEL_HEIGHT + 100);
    const centerX = svgWidth / 2;

    const nodes = calculatePositions(tree, centerX, 60, 0, initialSpacing);
    const edges = calculateEdges(tree, 0, 0, centerX, 60, 0, initialSpacing);

    return (
      <svg
        ref={svgRef}
        width="100%"
        height={svgHeight}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="tree-svg"
        data-testid="avl-tree-svg"
      >
        <defs>
          <marker
            id="arrowhead"
            markerWidth="10"
            markerHeight="10"
            refX="9"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 10 3, 0 6" fill="#6366f1" />
          </marker>
          <linearGradient id="nodeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
        </defs>

        {/* Edges */}
        {edges.map((edge, index) => (
          <line
            key={`edge-${index}`}
            x1={edge.x1}
            y1={edge.y1 + NODE_RADIUS}
            x2={edge.x2}
            y2={edge.y2 - NODE_RADIUS}
            stroke="#6366f1"
            strokeWidth="3"
            markerEnd="url(#arrowhead)"
            className="tree-edge"
            data-testid={`tree-edge-${index}`}
          />
        ))}

        {/* Nodes */}
        {nodes.map((node, index) => (
          <g key={`node-${index}`} className="tree-node-group" data-testid={`tree-node-${node.value}`}>
            <circle
              cx={node.x}
              cy={node.y}
              r={NODE_RADIUS}
              fill="url(#nodeGradient)"
              stroke="#1e40af"
              strokeWidth="2"
              className="tree-node"
            />
            <text
              x={node.x}
              y={node.y + 5}
              textAnchor="middle"
              fill="white"
              fontSize="16"
              fontWeight="600"
              data-testid={`node-value-${node.value}`}
            >
              {node.value}
            </text>
            <circle
              cx={node.x + NODE_RADIUS + 12}
              cy={node.y - NODE_RADIUS - 8}
              r="14"
              fill={node.balanceFactor === 0 ? "#10b981" : Math.abs(node.balanceFactor) === 1 ? "#fbbf24" : "#ef4444"}
              className="balance-indicator"
            />
            <text
              x={node.x + NODE_RADIUS + 12}
              y={node.y - NODE_RADIUS - 4}
              textAnchor="middle"
              fill="white"
              fontSize="12"
              fontWeight="700"
              data-testid={`balance-factor-${node.value}`}
            >
              {node.balanceFactor > 0 ? `+${node.balanceFactor}` : node.balanceFactor}
            </text>
          </g>
        ))}
      </svg>
    );
  };

  return (
    <div className="app-container" data-testid="avl-app-container">
      <div className="header-section">
        <h1 className="main-title" data-testid="app-title">
          AVL Tree Visualizer
        </h1>
        <p className="subtitle" data-testid="app-subtitle">
          Interactive Data Structure Visualization
        </p>
      </div>

      <div className="controls-section" data-testid="controls-section">
        <div className="control-group">
          <Input
            type="text"
            placeholder="Enter node value..."
            value={nodeValue}
            onChange={(e) => setNodeValue(e.target.value)}
            onKeyPress={handleKeyPress}
            className="node-input"
            disabled={isAnimating}
            data-testid="node-input"
          />
          <Button
            onClick={handleInsert}
            disabled={isAnimating}
            className="btn-insert"
            data-testid="insert-button"
          >
            Insert Node
          </Button>
        </div>

        <div className="action-buttons">
          <Button
            onClick={handleUndo}
            variant="outline"
            disabled={isAnimating}
            className="btn-undo"
            data-testid="undo-button"
          >
            Undo
          </Button>
          <Button
            onClick={handleClear}
            variant="outline"
            disabled={isAnimating}
            className="btn-clear"
            data-testid="clear-button"
          >
            Clear All
          </Button>
        </div>
      </div>

      {isAnimating && (
        <div className="animation-status" data-testid="animation-status">
          <div className="spinner"></div>
          <span>Animating rotation...</span>
        </div>
      )}

      <div className="tree-container" data-testid="tree-container">
        {renderTree()}
      </div>

      <div className="legend" data-testid="legend">
        <div className="legend-item">
          <div className="legend-circle" style={{ backgroundColor: "#10b981" }}></div>
          <span>Balanced (0)</span>
        </div>
        <div className="legend-item">
          <div className="legend-circle" style={{ backgroundColor: "#fbbf24" }}></div>
          <span>Slightly Unbalanced (±1)</span>
        </div>
        <div className="legend-item">
          <div className="legend-circle" style={{ backgroundColor: "#ef4444" }}></div>
          <span>Requires Rotation (±2)</span>
        </div>
      </div>
    </div>
  );
}

export default App;
