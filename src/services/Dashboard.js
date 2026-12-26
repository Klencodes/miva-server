// services/DashboardService.js
const Inventory = require('../models/Inventory');
const Invoice = require('../models/Invoice');
const Expense = require('../models/Expense');
const { Branch, Entity } = require('../models/Entity');
const { logActivity, ActivityActions } = require('../utils/activityLogger');

class DashboardService {
  /**
   * Format number to 2 decimal places
   */
  formatCurrency(value) {
    if (value === undefined || value === null || isNaN(value)) return 0;
    return Math.round(value * 100) / 100;
  }

  /**
   * Build entity match query
   * If entityId is null, return {} for all entities
   */
  _entityMatch(entityId) {
    return entityId ? { entity_id: entityId } : {};
  }

  /**
   * Build branch match query
   */
  _branchMatch(branchId) {
    return branchId ? { branch_id: branchId } : {};
  }

  /**
   * Apply date filters to a query
   */
  _applyDateFilters(query, dateFilter) {
    if (Object.keys(dateFilter).length > 0) {
      const dateQuery = {};
      if (dateFilter.$gte) dateQuery.$gte = dateFilter.$gte;
      if (dateFilter.$lte) dateQuery.$lte = dateFilter.$lte;
      
      if (Object.keys(dateQuery).length > 0) {
        query.created_at = dateQuery;
      }
    }
    return query;
  }

  /**
   * Get dashboard statistics
   */
  async getDashboardStats(entityId, filters = {}, user = null) {
    try {
      const { date_from, date_to, branch_id } = filters;

      const dateFilter = {};
      if (date_from) {
        const startDate = new Date(date_from);
        startDate.setHours(0, 0, 0, 0);
        dateFilter.$gte = startDate;
      }
      if (date_to) {
        const endDate = new Date(date_to);
        endDate.setHours(23, 59, 59, 999);
        dateFilter.$lte = endDate;
      }

      // If entityId is null (ALL_ENTITIES), get all entities
      let orgIds = [];
      let branchIds = [];
      
      if (!entityId) {
        // Get all entities and branches
        const entities = await Entity.find({ is_active: true });
        orgIds = entities.map(o => o.id);
        
        const branches = await Branch.find({ 
          entity_id: { $in: orgIds },
          is_active: true 
        });
        branchIds = branches.map(b => b.id);
      }

      const [
        inventoryStats,
        invoiceStats,
        expenseStats,
        recentTransactions,
        weeklySales,
        topSelling,
        inventoryByType,
        lowStockCount,
        invoiceStatusBreakdown,
        customerOwings,
        entityStats,
        branchStats,
      ] = await Promise.all([
        this.getInventoryStats(entityId, dateFilter, branch_id),
        this.getInvoiceStats(entityId, dateFilter, branch_id),
        this.getExpenseStats(entityId, dateFilter, branch_id),
        this.getRecentTransactions(entityId, 5, dateFilter, branch_id),
        this.getWeeklySales(entityId, dateFilter, branch_id),
        this.getTopSellingItems(entityId, 5, dateFilter, branch_id),
        this.getInventoryByType(entityId, branch_id),
        this.getLowStockCount(entityId, branch_id),
        this.getInvoiceStatusBreakdown(entityId, dateFilter, branch_id),
        this.getCustomerOwings(entityId, branch_id),
        this.getEntityStats(entityId),
        this.getBranchStats(entityId, branch_id),
      ]);

      // Log activity
      await logActivity({
        user_id: user?.id || user?._id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.DASHBOARD_VIEW,
        description: 'Dashboard viewed',
        metadata: {
          entity_id: entityId || 'ALL_ENTITIES',
          branch_id: branch_id || 'ALL_BRANCHES',
          total_items: inventoryStats.total_items || 0,
          total_invoices: invoiceStats.total_invoices || 0,
          date_from: date_from || null,
          date_to: date_to || null,
        },
        status: 'success',
      });

      return {
        summary: {
          total_items: inventoryStats.total_items || 0,
          total_invoices: invoiceStats.total_invoices || 0,
          total_revenue: invoiceStats.total_amount || 0,
          total_expenses: expenseStats.total_expenses || 0,
          net_profit: this.formatCurrency((invoiceStats.total_amount || 0) - (expenseStats.total_expenses || 0)),
          pending_invoices: invoiceStats.pending_count || 0,
          low_stock_items: lowStockCount.total || 0,
        },
        inventory: inventoryStats,
        invoices: invoiceStats,
        receivables: customerOwings,
        expenses: expenseStats,
        recent_transactions: recentTransactions,
        weekly_sales: weeklySales,
        top_selling_items: topSelling,
        inventory_by_type: inventoryByType,
        low_stock: lowStockCount,
        invoice_status_breakdown: invoiceStatusBreakdown,
        entities: entityStats,
        branches: branchStats,
      };
    } catch (error) {
      console.error('Error getting dashboard stats:', error);
      throw error;
    }
  }

  /**
   * Get inventory statistics
   */
  async getInventoryStats(entityId = null, dateFilter = {}, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };

    const stats = await Inventory.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          total_items:    { $sum: 1 },
          total_quantity: { $sum: '$quantity' },
          total_value:    { $sum: { $multiply: ['$quantity', '$cost'] } },
          total_price:    { $sum: { $multiply: ['$quantity', '$price'] } },
          avg_cost:       { $avg: '$cost' },
          avg_price:      { $avg: '$price' },
        },
      },
    ]);

    const result = stats[0] || {
      total_items: 0,
      total_quantity: 0,
      total_value: 0,
      total_price: 0,
      avg_cost: 0,
      avg_price: 0,
    };

    return {
      total_items: result.total_items || 0,
      total_quantity: result.total_quantity || 0,
      total_value: this.formatCurrency(result.total_value || 0),
      total_price: this.formatCurrency(result.total_price || 0),
      avg_cost: this.formatCurrency(result.avg_cost || 0),
      avg_price: this.formatCurrency(result.avg_price || 0),
    };
  }

  /**
   * Get invoice statistics
   */
  async getInvoiceStats(entityId = null, dateFilter = {}, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };
    this._applyDateFilters(matchQuery, dateFilter);

    const stats = await Invoice.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          total_invoices:  { $sum: 1 },
          total_amount:    { $sum: '$total' },
          total_discount:  {
            $sum: {
              $cond: [
                { $eq: ['$status', 'invoiced'] },
                { $ifNull: ['$discount_total', 0] },
                0,
              ],
            },
          },
          total_paid:      { $sum: '$amount_paid' },
          total_remaining: { $sum: { $subtract: ['$total', '$amount_paid'] } },
          pending_count: {
            $sum: { $cond: [{ $in: ['$status', ['proforma', 'quoted', 'invoiced']] }, 1, 0] }
          },
          paid_count: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] }
          },
          overdue_count: {
            $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] }
          },
        },
      },
    ]);

    const result = stats[0] || {
      total_invoices: 0,
      total_amount: 0,
      total_discount: 0,
      total_paid: 0,
      total_remaining: 0,
      pending_count: 0,
      paid_count: 0,
      overdue_count: 0,
    };

    return {
      total_invoices: result.total_invoices || 0,
      total_amount: this.formatCurrency(result.total_amount || 0),
      total_discount: this.formatCurrency(result.total_discount || 0),
      total_paid: this.formatCurrency(result.total_paid || 0),
      total_remaining: this.formatCurrency(result.total_remaining || 0),
      pending_count: result.pending_count || 0,
      paid_count: result.paid_count || 0,
      overdue_count: result.overdue_count || 0,
    };
  }

  /**
   * Get expense statistics
   */
  async getExpenseStats(entityId = null, dateFilter = {}, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };
    this._applyDateFilters(matchQuery, dateFilter);

    const stats = await Expense.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          total_expenses: { $sum: '$amount' },
          count: { $sum: 1 },
          avg_amount: { $avg: '$amount' },
          pending_count: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
          },
          paid_count: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] }
          },
          pending_amount: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] }
          },
          paid_amount: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] }
          }
        },
      },
    ]);

    const result = stats[0] || {
      total_expenses: 0,
      count: 0,
      avg_amount: 0,
      pending_count: 0,
      paid_count: 0,
      pending_amount: 0,
      paid_amount: 0,
    };

    return {
      total_expenses: this.formatCurrency(result.total_expenses || 0),
      count: result.count || 0,
      avg_amount: this.formatCurrency(result.avg_amount || 0),
      pending_count: result.pending_count || 0,
      paid_count: result.paid_count || 0,
      pending_amount: this.formatCurrency(result.pending_amount || 0),
      paid_amount: this.formatCurrency(result.paid_amount || 0),
    };
  }

  /**
   * Get invoice status breakdown
   */
  async getInvoiceStatusBreakdown(entityId = null, dateFilter = {}, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };
    this._applyDateFilters(matchQuery, dateFilter);

    const breakdown = await Invoice.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$total' },
        },
      },
    ]);

    const result = {
      proforma: { count: 0, amount: 0 },
      quoted: { count: 0, amount: 0 },
      invoiced: { count: 0, amount: 0 },
      partially: { count: 0, amount: 0 },
      paid: { count: 0, amount: 0 },
      cancelled: { count: 0, amount: 0 },
      overdue: { count: 0, amount: 0 },
    };

    breakdown.forEach(item => {
      if (result[item._id] !== undefined) {
        result[item._id] = {
          count: item.count || 0,
          amount: this.formatCurrency(item.amount || 0),
        };
      }
    });

    return result;
  }

  /**
   * Get recent transactions
   */
  async getRecentTransactions(entityId = null, limit = 10, dateFilter = {}, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };
    this._applyDateFilters(matchQuery, dateFilter);

    const invoices = await Invoice.find(matchQuery)
      .sort({ created_at: -1 })
      .limit(limit)
      .select('id number customer total status created_at');

    const transactions = invoices.map(inv => ({
      id: inv.id,
      type: 'invoice',
      description: `Invoice ${inv.number} - ${inv.customer?.name || 'Unknown Customer'}`,
      amount: this.formatCurrency(inv.total || 0),
      date: inv.created_at,
      status: inv.status,
      reference: inv.number,
    }));

    return transactions;
  }

  /**
   * Get weekly sales data
   */
  async getWeeklySales(entityId = null, dateFilter = {}, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
      status: { $in: ['invoiced', 'partially', 'paid'] },
    };
    this._applyDateFilters(matchQuery, dateFilter);

    const sales = await Invoice.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: {
            day: { $dayOfWeek: '$created_at' },
            week: { $week: '$created_at' },
            year: { $year: '$created_at' },
          },
          amount: { $sum: '$total' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.week': 1, '_id.day': 1 } },
    ]);

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const result = [];

    let today = new Date();
    if (dateFilter.$lte) {
      today = new Date(dateFilter.$lte);
    }

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dayName = dayNames[date.getDay()];
      const mongoDayOfWeek = date.getDay() + 1;

      const daySales = sales.find(s => s._id.day === mongoDayOfWeek);

      result.push({
        day: dayName,
        amount: this.formatCurrency(daySales?.amount || 0),
        count: daySales?.count || 0,
      });
    }

    return result;
  }

  /**
   * Get top selling items
   */
  async getTopSellingItems(entityId = null, limit = 5, dateFilter = {}, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };
    this._applyDateFilters(matchQuery, dateFilter);

    const items = await Invoice.aggregate([
      { $match: matchQuery },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.id',
          name: { $first: '$items.name' },
          quantity: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: limit },
    ]);

    return items.map(item => ({
      id: item._id,
      name: item.name || 'Unknown Item',
      quantity: item.quantity || 0,
      revenue: this.formatCurrency(item.revenue || 0),
    }));
  }

  /**
   * Get inventory by type
   */
  async getInventoryByType(entityId = null, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };

    const types = await Inventory.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          quantity: { $sum: '$quantity' },
          value: { $sum: { $multiply: ['$quantity', '$cost'] } },
        },
      },
    ]);

    return types.map(item => ({
      name: item._id ? item._id.charAt(0).toUpperCase() + item._id.slice(1) : 'Unknown',
      count: item.count || 0,
      quantity: item.quantity || 0,
      value: this.formatCurrency(item.value || 0),
    }));
  }

  /**
   * Get low stock items count
   */
  async getLowStockCount(entityId = null, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
    };

    const [low_stock, out_of_stock] = await Promise.all([
      Inventory.countDocuments({
        ...matchQuery,
        $expr: { $lte: ['$quantity', '$reorder_threshold'] },
        quantity: { $gt: 0 },
      }),
      Inventory.countDocuments({
        ...matchQuery,
        quantity: 0,
      }),
    ]);

    return {
      low_stock,
      out_of_stock,
      total: low_stock + out_of_stock,
    };
  }

  /**
   * Get entity statistics (for ALL_ENTITIES view)
   */
  async getEntityStats(entityId = null) {
    if (entityId) {
      // If specific entity, return just that one
      const org = await Entity.findOne({ id: entityId });
      if (!org) return [];
      return [{
        id: org.id,
        name: org.name,
        currency: org.currency,
        branch_count: await Branch.countDocuments({ entity_id: org.id }),
        is_active: org.is_active,
      }];
    }

    // ALL_ENTITIES - get all entities
    const entities = await Entity.find({ is_active: true });
    const stats = [];

    for (const org of entities) {
      const branchCount = await Branch.countDocuments({ entity_id: org.id });
      stats.push({
        id: org.id,
        name: org.name,
        branch_count: branchCount,
        is_active: org.is_active,
      });
    }

    return stats;
  }

  /**
   * Get branch statistics
   */
  async getBranchStats(entityId = null, branchId = null) {
    const matchQuery = {};
    if (entityId) matchQuery.entity_id = entityId;
    if (branchId) matchQuery.id = branchId;

    const branches = await Branch.find(matchQuery).select('id name entity_id is_active');
    
    const stats = [];
    for (const branch of branches) {
      const invoiceCount = await Invoice.countDocuments({ branch_id: branch.id });
      const inventoryCount = await Inventory.countDocuments({ branch_id: branch.id });
      
      stats.push({
        id: branch.id,
        name: branch.name,
        entity_id: branch.entity_id,
        invoice_count: invoiceCount,
        inventory_count: inventoryCount,
        is_active: branch.is_active,
      });
    }

    return stats;
  }

  /**
   * Get monthly revenue trend
   */
  async getMonthlyRevenue(entityId = null, months = 12, filters = {}) {
    const { date_from, date_to, branch_id } = filters;
    
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);
    startDate.setHours(0, 0, 0, 0);

    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branch_id),
      created_at: { $gte: startDate },
      status: { $in: ['invoiced', 'partially', 'paid'] },
    };

    if (date_from) {
      matchQuery.created_at.$gte = new Date(
        Math.max(new Date(date_from).getTime(), startDate.getTime())
      );
    }
    if (date_to) {
      matchQuery.created_at.$lte = new Date(date_to);
    }

    const revenue = await Invoice.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: {
            year: { $year: '$created_at' },
            month: { $month: '$created_at' },
          },
          amount: { $sum: '$total' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    return revenue.map(item => ({
      month: `${monthNames[item._id.month - 1]} ${item._id.year}`,
      amount: this.formatCurrency(item.amount || 0),
      count: item.count || 0,
    }));
  }

  /**
   * Get customer statistics
   */
  async getCustomerStats(entityId = null, filters = {}) {
    const { date_from, date_to, branch_id } = filters;
    
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branch_id),
    };

    if (date_from) {
      matchQuery.created_at = { $gte: new Date(date_from) };
    }
    if (date_to) {
      matchQuery.created_at = { ...matchQuery.created_at, $lte: new Date(date_to) };
    }

    const stats = await Invoice.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$customer.name',
          total_spent: { $sum: '$total' },
          invoice_count: { $sum: 1 },
          last_invoice: { $max: '$created_at' },
        },
      },
      { $sort: { total_spent: -1 } },
      { $limit: 10 },
    ]);

    return stats.map(item => ({
      name: item._id || 'Unknown Customer',
      total_spent: this.formatCurrency(item.total_spent || 0),
      invoice_count: item.invoice_count || 0,
      last_invoice: item.last_invoice,
    }));
  }

  /**
   * Get current outstanding invoice balances by customer.
   * Proforma, quoted, and cancelled invoices are not receivables.
   */
  async getCustomerOwings(entityId = null, branchId = null) {
    const matchQuery = {
      ...this._entityMatch(entityId),
      ...this._branchMatch(branchId),
      status: 'invoiced',
      $expr: { $gt: [{ $subtract: ['$total', { $ifNull: ['$amount_paid', 0] }] }, 0] },
    };

    const [totals, customers] = await Promise.all([
      Invoice.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: null,
            total_owing: { $sum: { $subtract: ['$total', { $ifNull: ['$amount_paid', 0] }] } },
            customer_names: { $addToSet: '$customer.name' },
          },
        },
      ]),
      Invoice.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$customer.name',
            email: { $first: '$customer.email' },
            phone: { $first: '$customer.phone' },
            total_owing: { $sum: { $subtract: ['$total', { $ifNull: ['$amount_paid', 0] }] } },
            invoice_count: { $sum: 1 },
          },
        },
        { $sort: { total_owing: -1, _id: 1 } },
        { $limit: 20 },
      ]),
    ]);

    const summary = totals[0] || { total_owing: 0, customer_names: [] };
    return {
      total_owing: this.formatCurrency(summary.total_owing || 0),
      customer_count: summary.customer_names?.filter(Boolean).length || 0,
      customers: customers.map((customer) => ({
        name: customer._id || 'Unknown Customer',
        email: customer.email || '',
        phone: customer.phone || '',
        total_owing: this.formatCurrency(customer.total_owing || 0),
        invoice_count: customer.invoice_count || 0,
      })),
    };
  }
}

module.exports = new DashboardService();