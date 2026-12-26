const { NotificationService } = require('../../dist/notifications/services/notification.service');
const { Notification } = require('../../dist/notifications/entities/notification.entity');
const { NotificationDeliveryLog } = require('../../dist/notifications/entities/notification-delivery-log.entity');
const { User } = require('../../dist/iam/entities/user.entity');

exports.testNotifications = db => new NotificationService(
  db.getRepository(Notification), db.getRepository(User), db.getRepository(NotificationDeliveryLog),
  { emitNotification() {} },
);
