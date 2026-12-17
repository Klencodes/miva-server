// services/InventoryService.js
const Inventory = require('../models/Inventory');
const { logActivity, ActivityActions } = require('../utils/activityLogger');

class InventoryService {
  /**
   * Format number to 2 decimal places
   */
  formatCurrency(value) {
    if (value === undefined || value === null || isNaN(value)) return 0;
    return Math.round(value * 100) / 100;
  }

  /**
   * Get all inventory items with pagination and filtering
   */
  async getItems(entityId, filters = {}, page = 1, limit = 10) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const skip = (page - 1) * limit;
      const query = { entity_id: entityId };

      // Branch filter - optional
      if (filters.branch_id) {
        query.branch_id = filters.branch_id;
      }

      // Search filter
      if (filters.search) {
        query.$or = [
          { name: { $regex: filters.search, $options: 'i' } },
          { description: { $regex: filters.search, $options: 'i' } },
          { part_number: { $regex: filters.search, $options: 'i' } },
          { sku: { $regex: filters.search, $options: 'i' } },
          { supplier: { $regex: filters.search, $options: 'i' } },
        ];
      }

      // Type filter
      if (filters.type) {
        query.type = filters.type;
      }

      // Category filter
      if (filters.category) {
        query.category = filters.category;
      }

      // Supplier filter
      if (filters.supplier) {
        query.supplier = { $regex: filters.supplier, $options: 'i' };
      }

      // Quantity range
      if (filters.min_quantity !== undefined || filters.max_quantity !== undefined) {
        query.quantity = {};
        if (filters.min_quantity !== undefined) {
          query.quantity.$gte = filters.min_quantity;
        }
        if (filters.max_quantity !== undefined) {
          query.quantity.$lte = filters.max_quantity;
        }
      }

      // Price range
      if (filters.min_price !== undefined || filters.max_price !== undefined) {
        query.price = {};
        if (filters.min_price !== undefined) {
          query.price.$gte = filters.min_price;
        }
        if (filters.max_price !== undefined) {
          query.price.$lte = filters.max_price;
        }
      }

      // Stock status
      if (filters.stock_status) {
        switch (filters.stock_status) {
          case 'in_stock':
            query.quantity = { $gt: 0 };
            break;
          case 'low_stock':
            query.$expr = { $lte: ['$quantity', '$reorder_threshold'] };
            query.quantity = { $gt: 0 };
            break;
          case 'out_of_stock':
            query.quantity = 0;
            break;
        }
      }

      const [items, total] = await Promise.all([
        Inventory.find(query)
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Inventory.countDocuments(query),
      ]);
      // Format currency values
      const formattedItems = items.map(item => ({
        ...item,
        cost: this.formatCurrency(item.cost || 0),
        price: this.formatCurrency(item.price || 0),
      }));
      
      return {
        items: formattedItems,
        count: total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error) {
      console.error('Error getting inventory items:', error);
      throw error;
    }
  }

  /**
   * Get inventory item by ID
   */
  async getItemById(entityId, id) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const item = await Inventory.findOne({ entity_id: entityId, id });
      if (!item) {
        throw new Error('INVENTORY_ITEM_NOT_FOUND');
      }

      const formattedItem = item.toObject ? item.toObject() : item;
      formattedItem.cost = this.formatCurrency(formattedItem.cost || 0);
      formattedItem.price = this.formatCurrency(formattedItem.price || 0);

      return formattedItem;
    } catch (error) {
      console.error('Error getting inventory item:', error);
      throw error;
    }
  }

  /**
   * Get low stock items
   */
  async getLowStockItems(entityId, branchId = null, page = 1, limit = 10) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const skip = (page - 1) * limit;
      const query = { 
        entity_id: entityId,
        $expr: { $lte: ['$quantity', '$reorder_threshold'] }
      };

      if (branchId) {
        query.branch_id = branchId;
      }

      const [items, total] = await Promise.all([
        Inventory.find(query)
          .sort({ quantity: 1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Inventory.countDocuments(query),
      ]);

      const formattedItems = items.map(item => ({
        ...item,
        cost: this.formatCurrency(item.cost || 0),
        price: this.formatCurrency(item.price || 0),
      }));

      return {
        items: formattedItems,
        count: total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error) {
      console.error('Error getting low stock items:', error);
      throw error;
    }
  }

  /**
   * Get inventory statistics
   */
  async getInventoryStats(entityId, branchId = null) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const matchQuery = { entity_id: entityId };
      if (branchId) {
        matchQuery.branch_id = branchId;
      }

      const stats = await Inventory.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: null,
            total_items: { $sum: 1 },
            total_quantity: { $sum: '$quantity' },
            total_cost: { $sum: { $multiply: ['$quantity', '$cost'] } },
            total_value: { $sum: { $multiply: ['$quantity', '$price'] } },
            avg_cost: { $avg: '$cost' },
            avg_price: { $avg: '$price' },
            low_stock_count: {
              $sum: { $cond: [{ $lte: ['$quantity', '$reorder_threshold'] }, 1, 0] }
            },
            out_of_stock_count: {
              $sum: { $cond: [{ $eq: ['$quantity', 0] }, 1, 0] }
            },
          },
        },
      ]);

      const result = stats[0] || {
        total_items: 0,
        total_quantity: 0,
        total_cost: 0,
        total_value: 0,
        avg_cost: 0,
        avg_price: 0,
        low_stock_count: 0,
        out_of_stock_count: 0,
      };

      return {
        total_items: result.total_items || 0,
        total_quantity: result.total_quantity || 0,
        total_cost: this.formatCurrency(result.total_cost || 0),
        total_value: this.formatCurrency(result.total_value || 0),
        avg_cost: this.formatCurrency(result.avg_cost || 0),
        avg_price: this.formatCurrency(result.avg_price || 0),
        low_stock_count: result.low_stock_count || 0,
        out_of_stock_count: result.out_of_stock_count || 0,
      };
    } catch (error) {
      console.error('Error getting inventory stats:', error);
      throw error;
    }
  }

  /**
   * Create inventory item
   */
  async createItem(entityId, data, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      if (!data.branch_id) {
        throw new Error('BRANCH_ID_REQUIRED');
      }

      if (!data.name) {
        throw new Error('NAME_REQUIRED');
      }

      // Check if part number already exists
      if (data.part_number) {
        const existing = await Inventory.findOne({ 
          entity_id: entityId, 
          branch_id: data.branch_id,
          part_number: data.part_number 
        });
        if (existing) {
          throw new Error('PART_NUMBER_ALREADY_EXISTS');
        }
      }

      const item = new Inventory({
        entity_id: entityId,
        branch_id: data.branch_id,
        branch_name: data.branch_name || 'Unknown Branch',
        name: data.name,
        description: data.description,
        part_number: data.part_number,
        sku: data.sku,
        type: data.type,
        category: data.category,
        unit: data.unit || 'pieces',
        quantity: data.quantity ?? 0,
        reorder_threshold: data.reorder_threshold ?? 10,
        cost: this.formatCurrency(data.cost ?? 0),
        price: this.formatCurrency(data.price ?? 0),
        supplier: data.supplier,
        supplier_contact: data.supplier_contact,
        location: data.location,
        bin_location: data.bin_location,
        weight: data.weight,
        dimensions: data.dimensions,
        image_url: data.image_url || data.image,
        metadata: data.metadata || {},
        created_by: user?.id || 'system',
        updated_by: user?.id || 'system',
      });

      await item.save();

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVENTORY_CREATED,
        description: `Inventory item created: ${item.name}`,
        metadata: {
          item_id: item.id,
          name: item.name,
          part_number: item.part_number,
          quantity: item.quantity,
          branch_id: item.branch_id,
          entity_id: item.entity_id,
        },
        status: 'success',
      });

      const formattedItem = item.toObject ? item.toObject() : item;
      formattedItem.cost = this.formatCurrency(formattedItem.cost || 0);
      formattedItem.price = this.formatCurrency(formattedItem.price || 0);

      return formattedItem;
    } catch (error) {
      console.error('Error creating inventory item:', error);
      throw error;
    }
  }

  /**
   * Bulk create inventory items
   */
  async bulkCreateItems(entityId, items, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const results = {
        success: [],
        errors: [],
      };

      for (const itemData of items) {
        try {
          const item = await this.createItem(entityId, itemData, user);
          results.success.push(item);
        } catch (error) {
          results.errors.push({
            data: itemData,
            error: error.message,
          });
        }
      }

      return results;
    } catch (error) {
      console.error('Error bulk creating inventory items:', error);
      throw error;
    }
  }

  /**
   * Update inventory item
   */
  async updateItem(entityId, id, data, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const item = await Inventory.findOne({ entity_id: entityId, id });
      if (!item) {
        throw new Error('INVENTORY_ITEM_NOT_FOUND');
      }

      const permissions = user?.permissions || {};
      if (data.quantity !== undefined && Number(data.quantity) !== Number(item.quantity) && permissions.can_adjust_stock !== true) {
        throw new Error('PERMISSION_DENIED_STOCK_ADJUSTMENT');
      }
      if (
        ((data.cost !== undefined && Number(data.cost) !== Number(item.cost)) ||
          (data.price !== undefined && Number(data.price) !== Number(item.price))) &&
        permissions.can_adjust_price !== true
      ) {
        throw new Error('PERMISSION_DENIED_PRICE_ADJUSTMENT');
      }

      // Check if part number already exists (if being changed)
      if (data.part_number && data.part_number !== item.part_number) {
        const existing = await Inventory.findOne({ 
          entity_id: entityId, 
          part_number: data.part_number 
        });
        if (existing) {
          throw new Error('PART_NUMBER_ALREADY_EXISTS');
        }
      }

      // Update fields
      if (data.name) item.name = data.name;
      if (data.description !== undefined) item.description = data.description;
      if (data.part_number) item.part_number = data.part_number;
      if (data.sku) item.sku = data.sku;
      if (data.type) item.type = data.type;
      if (data.category) item.category = data.category;
      if (data.unit) item.unit = data.unit;
      if (data.quantity !== undefined) item.quantity = data.quantity;
      if (data.reorder_threshold !== undefined) item.reorder_threshold = data.reorder_threshold;
      if (data.cost !== undefined) item.cost = this.formatCurrency(data.cost);
      if (data.price !== undefined) item.price = this.formatCurrency(data.price);
      if (data.supplier !== undefined) item.supplier = data.supplier;
      if (data.supplier_contact !== undefined) item.supplier_contact = data.supplier_contact;
      if (data.location !== undefined) item.location = data.location;
      if (data.bin_location !== undefined) item.bin_location = data.bin_location;
      if (data.weight !== undefined) item.weight = data.weight;
      if (data.dimensions !== undefined) item.dimensions = data.dimensions;
      if (data.image_url !== undefined) item.image_url = data.image_url;
      else if (data.image !== undefined) item.image_url = data.image;
      if (data.metadata) item.metadata = { ...item.metadata, ...data.metadata };
      
      item.updated_by = user?.id || 'system';

      await item.save();

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVENTORY_UPDATED,
        description: `Inventory item updated: ${item.name}`,
        metadata: {
          item_id: item.id,
          name: item.name,
          part_number: item.part_number,
          quantity: item.quantity,
          updated_by: user?.email || 'system',
        },
        status: 'success',
      });

      const formattedItem = item.toObject ? item.toObject() : item;
      formattedItem.cost = this.formatCurrency(formattedItem.cost || 0);
      formattedItem.price = this.formatCurrency(formattedItem.price || 0);

      return formattedItem;
    } catch (error) {
      console.error('Error updating inventory item:', error);
      throw error;
    }
  }

  /**
   * Adjust stock quantity
   */
  async adjustStock(entityId, id, data, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const item = await Inventory.findOne({ entity_id: entityId, id });
      if (!item) {
        throw new Error('INVENTORY_ITEM_NOT_FOUND');
      }

      const { quantity, type = 'set', reason } = data;

      const numericQuantity = Number(quantity);
      if (quantity === undefined || !Number.isFinite(numericQuantity) || numericQuantity < 0) {
        throw new Error('INVALID_QUANTITY');
      }

      let newQuantity = item.quantity;

      switch (type) {
        case 'add':
          newQuantity = item.quantity + numericQuantity;
          break;
        case 'subtract':
          if (item.quantity < numericQuantity) {
            throw new Error('INSUFFICIENT_STOCK');
          }
          newQuantity = item.quantity - numericQuantity;
          break;
        case 'set':
          newQuantity = numericQuantity;
          break;
        default:
          throw new Error('INVALID_ADJUSTMENT_TYPE');
      }

      // Ensure quantity is not negative
      if (newQuantity < 0) {
        throw new Error('INSUFFICIENT_STOCK');
      }

      const oldQuantity = item.quantity;
      item.quantity = newQuantity;
      item.updated_by = user?.id || 'system';

      // Log stock adjustment in metadata
      if (!item.metadata) item.metadata = {};
      if (!item.metadata.stock_adjustments) item.metadata.stock_adjustments = [];
      
      item.metadata.stock_adjustments.push({
        date: new Date(),
        old_quantity: oldQuantity,
        new_quantity: newQuantity,
        type: type,
        reason: reason || 'Stock adjustment',
        adjusted_by: user?.name || 'system',
        user_id: user?.id || null,
      });

      await item.save();

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVENTORY_UPDATED,
        description: `Stock adjusted for: ${item.name}`,
        metadata: {
          item_id: item.id,
          name: item.name,
          old_quantity: oldQuantity,
          new_quantity: newQuantity,
          adjustment_type: type,
          reason: reason,
          adjusted_by: user?.email || 'system',
        },
        status: 'success',
      });

      const formattedItem = item.toObject ? item.toObject() : item;
      formattedItem.cost = this.formatCurrency(formattedItem.cost || 0);
      formattedItem.price = this.formatCurrency(formattedItem.price || 0);

      return formattedItem;
    } catch (error) {
      console.error('Error adjusting stock:', error);
      throw error;
    }
  }

  /**
   * Delete inventory item
   */
  async deleteItem(entityId, id, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const item = await Inventory.findOne({ entity_id: entityId, id });
      if (!item) {
        throw new Error('INVENTORY_ITEM_NOT_FOUND');
      }

      await item.deleteOne();

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVENTORY_DELETED,
        description: `Inventory item deleted: ${item.name}`,
        metadata: {
          item_id: item.id,
          name: item.name,
          part_number: item.part_number,
          deleted_by: user?.email || 'system',
        },
        status: 'success',
      });

      return { message: 'Inventory item deleted successfully' };
    } catch (error) {
      console.error('Error deleting inventory item:', error);
      throw error;
    }
  }
}

module.exports = new InventoryService();